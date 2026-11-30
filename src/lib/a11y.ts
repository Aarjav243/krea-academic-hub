// Accessibility switches live in one cookie so the server can render them with no flash (prd.md 1.14).
export const A11Y_COOKIE = "krea_a11y";
export type A11y = { contrast: boolean; dyslexia: boolean; dark: boolean };

export const parseA11y = (v?: string): A11y => ({ contrast: !!v?.split(",").includes("contrast"), dyslexia: !!v?.split(",").includes("dyslexia"), dark: !!v?.split(",").includes("dark") });
export const formatA11y = (a: A11y) => [a.contrast && "contrast", a.dyslexia && "dyslexia", a.dark && "dark"].filter(Boolean).join(",");
