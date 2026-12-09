import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_LOCALE,
  FALLBACK_LOCALE,
  LOCALES,
  type Dictionary,
} from "./locales";

const STORAGE_KEY = "mexican-train-locale";

type TranslationKey = keyof Dictionary;

interface LocaleContextValue {
  locale: string;
  setLocale: (code: string) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  formatDate: (iso: string) => string;
  formatNumber: (value: number) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

function findEntry(code: string) {
  return LOCALES.find((entry) => entry.code === code);
}

function storedLocale(): string {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored && findEntry(stored)) {
      return stored;
    }
  } catch {
    // Storage unavailable (private mode): fall through to the default.
  }
  return DEFAULT_LOCALE;
}

function translate(
  dict: Dictionary,
  fallback: Dictionary,
  key: TranslationKey,
  vars?: Record<string, string | number>,
): string {
  let template: string = dict[key] ?? fallback[key] ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      template = template.replaceAll(`{${name}}`, String(value));
    }
  }
  return template;
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<string>(storedLocale);

  const entry = findEntry(locale) ?? findEntry(DEFAULT_LOCALE) ?? LOCALES[0];
  const fallbackEntry = findEntry(FALLBACK_LOCALE) ?? LOCALES[0];

  const setLocale = useCallback((code: string) => {
    if (!findEntry(code)) {
      return;
    }
    setLocaleState(code);
    try {
      window.localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // Storage unavailable: the choice simply does not persist.
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = entry.code;
    document.title = entry.dict.appTitle;
  }, [entry]);

  const value = useMemo<LocaleContextValue>(() => {
    const dateFormatter = new Intl.DateTimeFormat(entry.code, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
    const numberFormatter = new Intl.NumberFormat(entry.code);
    return {
      locale: entry.code,
      setLocale,
      t: (key, vars) => translate(entry.dict, fallbackEntry.dict, key, vars),
      formatDate: (iso) => dateFormatter.format(new Date(iso)),
      formatNumber: (n) => numberFormatter.format(n),
    };
  }, [entry, fallbackEntry, setLocale]);

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const context = useContext(LocaleContext);
  if (!context) {
    throw new Error("useLocale must be used inside LocaleProvider");
  }
  return context;
}
