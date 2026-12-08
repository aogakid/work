import type { AppProps } from "next/app";
import "../styles/tokens.css";

export default function MyApp({ Component, pageProps }: AppProps) {
  return <Component {...pageProps} />;
}
