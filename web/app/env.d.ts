/* The environment the cards' tools read, every name declared once (vite.config.ts says what the build's mean,
   playwright.config.ts and e2e/site.ts the browser suite's). */
declare namespace NodeJS {
  interface ProcessEnv {
    /* set by CI: the suite's reporter and forbidOnly */
    readonly CI?: string;
    /* the build: the base path, the data folder, the output folder */
    readonly CARDS_BASE?: string;
    readonly CARDS_DATA?: string;
    readonly CARDS_OUT?: string;
    /* the browser suite: 'old' or 'new', the old app's commit, and recording the titles (record.spec.ts) */
    readonly CARDS_TARGET?: string;
    readonly CARDS_OLD_REF?: string;
    readonly CARDS_RECORD?: string;
    /* the share pictures (src/share/make.ts): a Chromium to paint them with, in place of Chrome */
    readonly CARDS_CHROME?: string;
  }
}
