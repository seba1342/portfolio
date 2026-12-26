import Head from "next/head";

const SITE_NAME = "Sebastien Bailouni";
const SITE_URL = "https://sebastien.bailouni.com";

export default function Seo({
  description,
  path,
  title,
}: {
  description: string;
  path?: string;
  title?: string;
}) {
  const fullTitle = title ? `${title} | ${SITE_NAME}` : SITE_NAME;

  return (
    <Head>
      <title>{fullTitle}</title>
      <meta content={description} name="description" />
      <meta content={fullTitle} property="og:title" />
      <meta content={description} property="og:description" />
      <meta content="website" property="og:type" />
      {path && <meta content={`${SITE_URL}${path}`} property="og:url" />}
      <meta content={`${SITE_URL}/share.png`} property="og:image" />
      <meta content="image/png" property="og:image:type" />
      <meta content="1238" property="og:image:width" />
      <meta content="826" property="og:image:height" />
    </Head>
  );
}
