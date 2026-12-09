import en from "./en.json";
import es from "./es.json";
import fr from "./fr.json";
import it from "./it.json";
import ptBR from "./pt-BR.json";
import zhCN from "./zh-CN.json";

// The dictionary type comes from the English reference file. Every other
// locale is checked against it at compile time, so a missing key fails
// the TypeScript build. Adding a language is: add its JSON file and one
// line in LOCALES below.
export type Dictionary = typeof en;

export interface LocaleEntry {
  code: string;
  name: string;
  dict: Dictionary;
}

export const LOCALES: LocaleEntry[] = [
  { code: "pt-BR", name: "Português (Brasil)", dict: ptBR },
  { code: "en", name: "English", dict: en },
  { code: "es", name: "Español", dict: es },
  { code: "fr", name: "Français", dict: fr },
  { code: "it", name: "Italiano", dict: it },
  { code: "zh-CN", name: "简体中文", dict: zhCN },
];

export const DEFAULT_LOCALE = "pt-BR";
export const FALLBACK_LOCALE = "en";
