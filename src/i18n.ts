import { invoke, isTauri } from "@tauri-apps/api/core";

import en from "./locales/en.json";
import enUi from "./locales/en.ui.json";
import ko from "./locales/ko.json";
import koUi from "./locales/ko.ui.json";

import {
  DEFAULT_LANGUAGE,
  LANGUAGE_STORAGE_KEY,
  readLanguagePreference,
  resolveAppLanguage,
  resolveLanguagePreference,
  writeLanguagePreference,
  type AppLanguage,
  type AppLanguagePreference,
} from "./language";

export {
  APP_LANGUAGES,
  APP_LANGUAGE_PREFERENCES,
  DEFAULT_LANGUAGE,
  DEFAULT_LANGUAGE_PREFERENCE,
  LANGUAGE_STORAGE_KEY,
  isAppLanguage,
  isAppLanguagePreference,
  readLanguagePreference,
  resolveAppLanguage,
  resolveLanguagePreference,
  resolveSystemAppLanguage,
  writeLanguagePreference,
} from "./language";
export type { AppLanguage, AppLanguagePreference } from "./language";

type NestedCatalog = {
  readonly [key: string]: string | NestedCatalog;
};

type LanguageResources = Record<
  AppLanguage,
  {
    readonly translation: NestedCatalog;
    readonly ui: Readonly<Record<string, string>>;
  }
>;

const resources: LanguageResources = {
  en: { translation: en, ui: enUi },
  ko: { translation: ko, ui: koUi },
};

function getSystemLanguageCandidates(): readonly string[] {
  if (typeof navigator === "undefined") return [];
  return Array.isArray(navigator.languages) && navigator.languages.length > 0
    ? navigator.languages
    : navigator.language
      ? [navigator.language]
      : [];
}

function getLanguageStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readStoredLanguagePreference(): AppLanguagePreference {
  const envDefault = (
    import.meta.env as Record<string, string | boolean | undefined> | undefined
  )?.VITE_BUZZ_DEFAULT_LANGUAGE;
  return readLanguagePreference(
    getLanguageStorage(),
    resolveLanguagePreference(envDefault),
  );
}

function lookupNested(
  catalog: NestedCatalog | undefined,
  key: string,
): string | undefined {
  if (!catalog) return undefined;
  let current: string | NestedCatalog | undefined = catalog;
  for (const segment of key.split(".")) {
    if (!current || typeof current !== "object") return undefined;
    current = current[segment];
  }
  return typeof current === "string" ? current : undefined;
}

function interpolate(
  template: string,
  params?: Readonly<Record<string, string | number>>,
): string {
  if (!params) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (match, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : match,
  );
}

type LanguageChangeListener = (language: AppLanguage) => void;

export interface AppI18n {
  resolvedLanguage: AppLanguage;
  getResource(
    language: string,
    namespace: "translation" | "ui",
    key: string,
  ): string | undefined;
  t(
    key: string,
    params?: Readonly<Record<string, string | number>>,
  ): string;
  changeLanguage(language: AppLanguage): Promise<void>;
  on(event: "languageChanged", listener: LanguageChangeListener): void;
  off(event: "languageChanged", listener: LanguageChangeListener): void;
}

export function createAppI18n(
  catalogResources: LanguageResources,
  initialLanguage: AppLanguage,
): AppI18n {
  let currentLanguage: AppLanguage = initialLanguage;
  const listeners = new Set<LanguageChangeListener>();

  const instance: AppI18n = {
    get resolvedLanguage() {
      return currentLanguage;
    },
    set resolvedLanguage(next: AppLanguage) {
      currentLanguage = next;
    },
    getResource(language, namespace, key) {
      const lang =
        language === "ko" || language === "en" ? language : DEFAULT_LANGUAGE;
      if (namespace === "ui") {
        return catalogResources[lang].ui[key];
      }
      return lookupNested(catalogResources[lang].translation, key);
    },
    t(key, params) {
      const template =
        lookupNested(catalogResources[currentLanguage].translation, key) ??
        lookupNested(catalogResources[DEFAULT_LANGUAGE].translation, key) ??
        key;
      return interpolate(template, params);
    },
    async changeLanguage(language) {
      if (currentLanguage === language) return;
      currentLanguage = language;
      for (const listener of listeners) listener(language);
    },
    on(_event, listener) {
      listeners.add(listener);
    },
    off(_event, listener) {
      listeners.delete(listener);
    },
  };

  return instance;
}

export interface LanguagePreferenceState {
  readonly preference: AppLanguagePreference;
  readonly saved: boolean;
  readonly nativeSynced: boolean;
  readonly changeFailed: boolean;
  readonly failedPreference: AppLanguagePreference | null;
}

let preferenceState: LanguagePreferenceState = {
  preference: readStoredLanguagePreference(),
  saved: true,
  nativeSynced: true,
  changeFailed: false,
  failedPreference: null,
};
const preferenceListeners = new Set<() => void>();

/** Current session preference, including a choice that storage could not save. */
export function getLanguagePreferenceState(): LanguagePreferenceState {
  return preferenceState;
}

/** Observe preference persistence separately from rendered language changes. */
export function subscribeLanguagePreference(listener: () => void): () => void {
  preferenceListeners.add(listener);
  return () => {
    preferenceListeners.delete(listener);
  };
}

export const i18n = createAppI18n(
  resources,
  resolveAppLanguage(preferenceState.preference, getSystemLanguageCandidates()),
);

function applyDocumentLanguage(language: AppLanguage) {
  if (typeof document !== "undefined") {
    document.documentElement.lang = language;
  }
}

applyDocumentLanguage(resolveAppLanguage(i18n.resolvedLanguage));

async function syncNativeLanguage(language: AppLanguage): Promise<boolean> {
  if (typeof window !== "undefined") {
    try {
      if (isTauri()) {
        await invoke("set_desktop_language", { language });
      }
      return true;
    } catch (error) {
      console.warn("GUJO Chat could not update its native menu language", error);
      return false;
    }
  }
  return true;
}

let languageRequest = 0;
let languageChangeQueue: Promise<unknown> = syncNativeLanguage(
  resolveAppLanguage(i18n.resolvedLanguage),
).then((nativeSynced) => {
  if (languageRequest !== 0 || nativeSynced) return;
  preferenceState = { ...preferenceState, nativeSynced };
  for (const listener of preferenceListeners) listener();
});

function applyLanguagePreference(
  preference: AppLanguagePreference,
  persist: boolean,
): Promise<{ saved: boolean; nativeSynced: boolean }> {
  const request = ++languageRequest;
  const language = resolveAppLanguage(
    preference,
    getSystemLanguageCandidates(),
  );
  const currentResult = () => ({
    saved: preferenceState.saved,
    nativeSynced: preferenceState.nativeSynced,
  });
  const operation = languageChangeQueue.then(async () => {
    if (request !== languageRequest) return currentResult();
    try {
      await i18n.changeLanguage(language);
      if (request !== languageRequest) return currentResult();
      applyDocumentLanguage(language);
      const nativeSynced = await syncNativeLanguage(language);
      if (request !== languageRequest) return currentResult();
      const saved =
        !persist || writeLanguagePreference(getLanguageStorage(), preference);
      preferenceState = {
        preference,
        saved,
        nativeSynced,
        changeFailed: false,
        failedPreference: null,
      };
      for (const listener of preferenceListeners) listener();
      return { saved, nativeSynced };
    } catch (error) {
      if (request === languageRequest) {
        preferenceState = {
          ...preferenceState,
          changeFailed: true,
          failedPreference: preference,
        };
        for (const listener of preferenceListeners) listener();
      }
      throw error;
    }
  });
  languageChangeQueue = operation.then(
    () => undefined,
    () => undefined,
  );
  return operation;
}

export function setAppLanguage(preference: AppLanguagePreference) {
  return applyLanguagePreference(preference, true);
}

if (
  typeof window !== "undefined" &&
  typeof window.addEventListener === "function"
) {
  window.addEventListener("storage", (event) => {
    if (event.key !== null && event.key !== LANGUAGE_STORAGE_KEY) return;
    if (event.storageArea && event.storageArea !== getLanguageStorage()) return;
    const preference =
      event.newValue === null
        ? readStoredLanguagePreference()
        : resolveLanguagePreference(event.newValue);
    void applyLanguagePreference(preference, false).catch(() => {});
  });
}
