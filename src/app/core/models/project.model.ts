export type ProjectStatus = 'completed' | 'in-progress';

export interface Project {
  readonly id: string;
  readonly number: string;
  readonly status: ProjectStatus;
  /** Technology ids, resolved against TECHNOLOGIES. */
  readonly technologies: readonly string[];
  readonly images: readonly string[];
  readonly repositoryUrl?: string;
  readonly demoUrl?: string;
}
