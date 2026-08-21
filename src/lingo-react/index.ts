import {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
  type ReactNode,
  type FC,
  createElement,
} from 'react';
import type { LingoInstance, Locale, TranslateVars, Direction, LocaleInfo } from '../types';
import { formatCurrency, formatDate, formatNumber } from '../utils/format.utils';

interface LingoContextValue {
  t: (key: string, vars?: TranslateVars) => string;
  locale: Locale;
  setLocale: (locale: Locale) => Promise<void>;
  locales: Locale[];
  direction: Direction;
  isLoading: boolean;
  remoteFetchError: string | null;
  getLocaleInfo: (locale: Locale) => LocaleInfo | undefined;
  refreshRemote: (options?: { locale?: Locale; force?: boolean }) => Promise<void>;
}

const LingoContext = createContext<LingoContextValue | null>(null);

interface LingoProviderProps {
  instance: LingoInstance;
  children: ReactNode;
}

export const LingoProvider: FC<LingoProviderProps> = ({ instance, children }) => {
  const [locale, setLocaleState] = useState<Locale>(instance.locale);
  const [direction, setDirection] = useState<Direction>(instance.direction);
  const [isLoading, setIsLoading] = useState(instance.isLoading);
  const [stateRevision, setStateRevision] = useState(0);
  const [remoteFetchError, setRemoteFetchError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = instance.subscribe((next) => {
      setLocaleState(next.locale);
      setDirection(next.direction);
      setIsLoading(next.isLoading);
      setStateRevision(next.stateRevision);
      setRemoteFetchError(next.remoteFetchError);
    });
    return unsub;
  }, [instance]);

  const setLocale = useCallback(
    async (l: Locale) => {
      await instance.setLocale(l);
    },
    [instance]
  );

  const t = useCallback(
    (key: string, vars?: TranslateVars) => instance.t(key, vars),
    [instance, stateRevision]
  );

  const value = useMemo<LingoContextValue>(
    () => ({
      t,
      locale,
      setLocale,
      locales: instance.locales,
      direction,
      isLoading,
      remoteFetchError,
      getLocaleInfo: instance.getLocaleInfo,
      refreshRemote: instance.refreshRemote.bind(instance),
    }),
    [instance, t, locale, direction, isLoading, remoteFetchError, setLocale]
  );

  return createElement(
    LingoContext.Provider,
    { value },
    createElement('div', { dir: direction, lang: locale }, children)
  );
};

export function useLingo(): LingoContextValue {
  const ctx = useContext(LingoContext);
  if (!ctx) {
    throw new Error('useLingo must be used within a <LingoProvider>');
  }
  return ctx;
}

export function useTranslate(): (key: string, vars?: TranslateVars) => string {
  const { t } = useLingo();
  return t;
}

export function useLocale(): { locale: Locale; setLocale: (l: Locale) => Promise<void>; locales: Locale[] } {
  const { locale, setLocale, locales } = useLingo();
  return { locale, setLocale, locales };
}

export function useDirection(): Direction {
  const { direction } = useLingo();
  return direction;
}

export function useLingoFormat() {
  const { locale } = useLingo();
  return {
    locale,
    formatDate: (value: Date | number | string, options?: Intl.DateTimeFormatOptions) =>
      formatDate(locale, value, options),
    formatNumber: (value: number, options?: Intl.NumberFormatOptions) =>
      formatNumber(locale, value, options),
    formatCurrency: (value: number, currency: string, options?: Intl.NumberFormatOptions) =>
      formatCurrency(locale, value, currency, options),
  };
}


interface TProps {
  k: string;
  vars?: TranslateVars;
  as?: keyof HTMLElementTagNameMap;
  className?: string;
  style?: React.CSSProperties;
}

export const T: FC<TProps> = ({ k, vars, as: Tag = 'span', className, style }) => {
  const { t } = useLingo();
  return createElement(Tag, { className, style }, t(k, vars));
};



interface LingoProps {
  k: string;
  vars?: TranslateVars;
  as?: keyof HTMLElementTagNameMap;
  className?: string;
  style?: React.CSSProperties;
  children?: (translated: string) => ReactNode;
}

export const Lingo: FC<LingoProps> = ({ k, vars, as: Tag = 'span', className, style, children }) => {
  const { t } = useLingo();
  const translated = t(k, vars);

  if (children) {
    return createElement(Tag, { className, style }, children(translated));
  }

  return createElement(Tag, { className, style }, translated);
};

interface LocaleSwitcherProps {
  className?: string;
  style?: React.CSSProperties;
}

export const LocaleSwitcher: FC<LocaleSwitcherProps> = ({ className, style }) => {
  const { locale, setLocale, locales, getLocaleInfo } = useLingo();

  return createElement(
    'select',
    {
      value: locale,
      onChange: (e: React.ChangeEvent<HTMLSelectElement>) => setLocale(e.target.value),
      className,
      style,
      'aria-label': 'Select language',
    },
    locales.map((l) => {
      const info = getLocaleInfo(l);
      return createElement(
        'option',
        { key: l, value: l },
        info ? `${info.flag ?? ''} ${info.nativeName}` : l
      );
    })
  );
};
