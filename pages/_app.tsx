import "../styles/globals.scss";
import type { AppProps } from "next/app";
import { IBM_Plex_Sans } from "next/font/google";
import { ThemeProvider } from "../src/utils/ThemeContext";

// Downloaded at build time and served from this site
const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

function MyApp({ Component, pageProps }: AppProps) {
  return (
    <ThemeProvider>
      <style jsx global>{`
        :root {
          --font-sans: ${plexSans.style.fontFamily};
        }
      `}</style>
      <Component {...pageProps} />
    </ThemeProvider>
  );
}

export default MyApp;
