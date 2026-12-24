import "./style.css";
export const metadata = { title: "Copa da Várzea" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR"><head><link href="https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;700&display=swap" rel="stylesheet" /></head><body>{children}</body></html>;
}
