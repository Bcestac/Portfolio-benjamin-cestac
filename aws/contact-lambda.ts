import {
  DELETE,
  GET,
  HEAD,
  OPTIONS,
  PATCH,
  PUT,
  type ContactRequestOptions,
  handleContactPost,
} from '../api/contact.ts';

const MAX_BODY_BYTES = 64 * 1024;

export interface ApiGatewayHttpV2Event {
  version?: string;
  rawPath?: string;
  rawQueryString?: string;
  headers?: Record<string, string | undefined>;
  cookies?: string[];
  body?: string | null;
  isBase64Encoded?: boolean;
  requestContext?: {
    domainName?: string;
    http?: {
      method?: string;
      path?: string;
      sourceIp?: string;
      userAgent?: string;
    };
  };
}

export interface ApiGatewayHttpV2Result {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
  isBase64Encoded: boolean;
}

const NON_POST_HANDLERS: Record<string, () => Response> = {
  GET,
  PUT,
  PATCH,
  DELETE,
  HEAD,
  OPTIONS,
};

function toWebHeaders(rawHeaders?: Record<string, string | undefined>): Headers {
  const headers = new Headers();
  if (!rawHeaders) return headers;

  for (const [key, value] of Object.entries(rawHeaders)) {
    if (typeof value === 'string') {
      headers.set(key, value);
    }
  }
  return headers;
}

async function toGatewayResult(
  response: Response,
  method: string,
): Promise<ApiGatewayHttpV2Result> {
  const headers: Record<string, string> = {};
  for (const [key, value] of response.headers.entries()) {
    headers[key] = value;
  }

  return {
    statusCode: response.status,
    headers,
    body: method === 'HEAD' ? '' : await response.text(),
    isBase64Encoded: false,
  };
}

/**
 * Creates an AWS Lambda handler for API Gateway HTTP API (payload format 2.0)
 * delegating POST validation, rate limiting, and Resend delivery to `api/contact.ts`.
 */
export function createContactLambdaHandler(
  defaultOptions?: Omit<ContactRequestOptions, 'clientIp'>,
): (event: ApiGatewayHttpV2Event) => Promise<ApiGatewayHttpV2Result> {
  return async (event: ApiGatewayHttpV2Event): Promise<ApiGatewayHttpV2Result> => {
    const method = (event.requestContext?.http?.method ?? 'GET').toUpperCase();

    if (method !== 'POST') {
      const handlerFn = NON_POST_HANDLERS[method] ?? GET;
      return toGatewayResult(handlerFn(), method);
    }

    let bodyBytes: Uint8Array | undefined;
    if (typeof event.body === 'string' && event.body.length > 0) {
      const buffer = event.isBase64Encoded
        ? Buffer.from(event.body, 'base64')
        : Buffer.from(event.body, 'utf8');

      if (buffer.byteLength > MAX_BODY_BYTES) {
        return {
          statusCode: 413,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
          },
          body: JSON.stringify({ error: 'payload_too_large' }),
          isBase64Encoded: false,
        };
      }

      bodyBytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    }

    const domain = event.requestContext?.domainName || 'localhost';
    const path = event.rawPath || event.requestContext?.http?.path || '/api/contact';
    const query = event.rawQueryString ? `?${event.rawQueryString}` : '';
    const url = `https://${domain}${path.startsWith('/') ? path : `/${path}`}${query}`;

    const request = new Request(url, {
      method: 'POST',
      headers: toWebHeaders(event.headers),
      body: bodyBytes,
    });

    // Always trust API Gateway's verified sourceIp rather than client-supplied X-Forwarded-For.
    const trustedIp = event.requestContext?.http?.sourceIp ?? '';

    const response = await handleContactPost(request, {
      ...defaultOptions,
      clientIp: trustedIp,
    });

    return toGatewayResult(response, method);
  };
}

export const handler = createContactLambdaHandler();
