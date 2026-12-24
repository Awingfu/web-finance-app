import "../styles/globals.scss";
import type { AppProps } from "next/app";
import { Figtree } from "next/font/google";
import { ThemeProvider } from "../src/utils/ThemeContext";

// Downloaded at build time and served from this site
const figtree = Figtree({ subsets: ["latin"] });

function MyApp({ Component, pageProps }: AppProps) {
  return (
    <ThemeProvider>
      <style jsx global>{`
        :root {
          --font-sans: ${figtree.style.fontFamily};
        }
      `}</style>
      <Component {...pageProps} />
    </ThemeProvider>
  );
}

export default MyApp;
