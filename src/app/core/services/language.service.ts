import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';

export type Language = 'en' | 'es';
type Dictionary = Record<string, unknown>;

const STORAGE_KEY = 'lang';
const SUPPORTED: readonly Language[] = ['en', 'es'];
const DEFAULT: Language = 'en';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly document = inject(DOCUMENT);
  private readonly _lang = signal<Language>(DEFAULT);
  private readonly dictionaries = signal<Partial<Record<Language, Dictionary>>>({});

  readonly lang = this._lang.asReadonly();
  readonly languages = SUPPORTED;
  private readonly current = computed(() => this.dictionaries()[this._lang()] ?? {});

  constructor() {
    effect(() => {
      this.document.documentElement.lang = this._lang();
    });
  }

  /** Called once at startup (APP_INITIALIZER) so the first paint is already translated. */
  async init(): Promise<void> {
    const stored = this.readStored();
    await Promise.all([this.load(DEFAULT), stored !== DEFAULT ? this.load(stored) : undefined]);
    this._lang.set(this.dictionaries()[stored] ? stored : DEFAULT);
  }

  async setLanguage(lang: Language): Promise<void> {
    if (!this.dictionaries()[lang]) await this.load(lang);
    if (!this.dictionaries()[lang]) return; // load failed: stay on current language
    this._lang.set(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* ignore */
    }
  }

  /** Reactive lookup: reads signals, so templates update on language change. */
  t(key: string): string {
    return this.resolve(this.current(), key) ?? this.resolve(this.dictionaries()[DEFAULT] ?? {}, key) ?? key;
  }

  /** Reactive lookup of a list of strings (e.g. bullet points). */
  list(key: string): string[] {
    const node = this.node(this.current(), key) ?? this.node(this.dictionaries()[DEFAULT] ?? {}, key);
    return Array.isArray(node) ? node.filter((v): v is string => typeof v === "string") : [];
  }

  private resolve(dict: Dictionary, key: string): string | undefined {
    const node = this.node(dict, key);
    return typeof node === "string" ? node : undefined;
  }

  private node(dict: Dictionary, key: string): unknown {
    let node: unknown = dict;
    for (const part of key.split(".")) {
      if (node && typeof node === "object" && part in node) node = (node as Dictionary)[part];
      else return undefined;
    }
    return node;
  }

  private async load(lang: Language): Promise<void> {
    try {
      const res = await fetch(`i18n/${lang}.json`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as Dictionary;
      this.dictionaries.update((d) => ({ ...d, [lang]: data }));
    } catch (err) {
      console.warn(`[i18n] could not load "${lang}"`, err);
    }
  }

  private readStored(): Language {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      if (v && (SUPPORTED as readonly string[]).includes(v)) return v as Language;
    } catch {
      /* ignore */
    }
    return DEFAULT;
  }
}
