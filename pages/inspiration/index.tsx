import InspirationCanvas from "@/components/InspirationCanvas";
import { shuffleArray } from "@/lib/helpers";
import type { InspirationItem } from "@/components/InspirationCanvas";
import type { InferGetStaticPropsType } from "next";

type ArenaBlock = {
  base_class: string;
  id: number;
  image?: { square: { url: string } } | null;
  source?: { url: string } | null;
  title: null | string;
};

export async function getStaticProps() {
  const res = await fetch(
    "https://api.are.na/v2/channels/the-interwebz?per=100",
  );
  const data = (await res.json()) as { contents: ArenaBlock[] };
  const items = data.contents.flatMap((block): InspirationItem[] => {
    const href = block?.source?.url;
    const image = block?.image?.square.url;
    if (block?.base_class !== "Block" || !href || !image) return [];
    return [{ href, id: block.id, image, title: block.title || href }];
  });
  return {
    props: { items: shuffleArray(items) as InspirationItem[] },
    revalidate: 86400,
  };
}

export default function Inspiration({
  items,
}: InferGetStaticPropsType<typeof getStaticProps>) {
  if (items.length === 0) return null;
  return <InspirationCanvas items={items} />;
}
