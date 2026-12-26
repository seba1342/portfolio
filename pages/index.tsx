import dynamic from "next/dynamic";
import Content from "@/components/Layout/Content";
import Projects from "@/components/Projects";
import ScrambleOnHover from "@/components/ScrambleOnHover";
import Seo from "@/components/Seo";
import { Body, Titles } from "@/components/text";
import gratitudesImage from "./projects/gratitudes/assets/gratitudes.png";

const VolumetricClouds = dynamic(
  () => import("@/components/VolumetricClouds"),
  { ssr: false },
);

export default function Home() {
  return (
    <Content>
      <Seo
        description="I use code to build engaging interactions and experiences."
        path="/"
      />
      <div className="flex flex-col  min-h-full justify-end md:pt-24">
        <Titles.H1>
          I use code to build&nbsp;engaging interactions and experiences.
        </Titles.H1>
        <Body.Default className="font-light">
          I am currently working on{" "}
          <a
            className="font-sans sm:font-mono underline underline-offset-2"
            href="https://xmo.au"
            target="_blank"
          >
            <ScrambleOnHover>xmo.au</ScrambleOnHover>
          </a>
          {" "}with an incredible group of people.
        </Body.Default>
      </div>
      <Projects>
        <Projects.Project
          href="/projects/flight-tracker"
          title="Flight Tracker"
        >
          <VolumetricClouds
            className="absolute inset-0 h-full w-full"
            maxFps={24}
            showControls={false}
          />
          <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-oatmeal to-oatmeal/0 pointer-events-none" />
          <div className="absolute inset-0 border border-bark rounded-2xl z-10 pointer-events-none" />
        </Projects.Project>
        <Projects.Project
          backgroundClass="gratitudes__background"
          href="/projects/gratitudes"
          image={gratitudesImage}
          subtitle="A daily journalling app."
          title="Gratitudes"
        />
      </Projects>
    </Content>
  );
}
