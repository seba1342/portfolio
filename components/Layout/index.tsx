import dynamic from "next/dynamic";
import { Geist, Geist_Mono } from "next/font/google";
import localFont from "next/font/local";
import Head from "next/head";
import { useRouter } from "next/router";
import Header from "../Header";
import Footer from "./Footer";

const Campfire = dynamic(() => import("../Campfire"), { ssr: false });

export const tobias = localFont({
  display: "swap",
  src: "./fonts/Tobias-Light.woff2",
  variable: "--font-tobias",
});

export const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
});

export const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { pathname } = useRouter();
  // The inspiration canvas fills the whole screen, so there is no page end
  const hasFooter = pathname !== "/inspiration";

  return (
    <div
      className={`${tobias.variable} ${geist.variable} ${geistMono.variable} flex flex-col text-pretty flex-1 min-h-[100vh] justify-between`}
      lang="en"
    >
      <Head>
        <link
          href="/apple-touch-icon.png"
          rel="apple-touch-icon"
          sizes="180x180"
        />
        <link
          href="/favicon-32x32.png"
          rel="icon"
          sizes="32x32"
          type="image/png"
        />
        <link
          href="/favicon-16x16.png"
          rel="icon"
          sizes="16x16"
          type="image/png"
        />
        <link href="/site.webmanifest" rel="manifest" />
      </Head>

      <div className="pb-16">
        <Header />
        <main>{children}</main>
      </div>
      {hasFooter && <Footer />}
    </div>
  );
}
