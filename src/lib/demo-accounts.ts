// The five one-click demo accounts (prd.md section 3). All names are made up.
// Everyone seeded shares one password, shown on the login page.
export const DEMO_PASSWORD = "krea-demo";

// One-click logins, the shared password on the login page and the public Reset button exist only when DEMO_MODE=1 (set it in .env for the laptop demo and on the pitch server).
export const demoMode = () => process.env.DEMO_MODE === "1";

export const DEMO_ACCOUNTS = [
  { role: "Student", name: "Meera Iyer", email: "meera.iyer@demo.krea-hub.test", note: "SIASUG2024-117 · Data Science" },
  { role: "Professor", name: "Dr. Arjun Menon", email: "arjun.menon@demo.krea-hub.test", note: "Data Science" },
  { role: "TA", name: "Kavya Nair", email: "kavya.nair@demo.krea-hub.test", note: "Teaching assistant" },
  { role: "HOD", name: "Prof. Sunita Rao", email: "sunita.rao@demo.krea-hub.test", note: "Data Science" },
  { role: "Admin", name: "Rahul Verma", email: "rahul.verma@demo.krea-hub.test", note: "SIAS Office of Academic Administration" },
] as const;
