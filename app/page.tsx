import { Fragment } from "react";
import { ChapterScene, Hero, Passage, Reach, Research } from "@/components/story/Scenes";
import { StoryRail } from "@/components/story/StoryRail";
import { chapters, sceneAccent } from "@/content/journey";

export default function Home() {
  return (
    <>
      <Hero />
      {chapters.map((chapter, i) => {
        const next = chapters[i + 1];
        const before = i > 0 ? chapters[i - 1].passage : undefined;
        // after a vehicle the chapter simply lands; otherwise the cells fly straight here, under the line of travel
        return (
          <Fragment key={chapter.id}>
            <ChapterScene chapter={chapter} index={i} lead={before?.vehicle ? 0.9 : i === 0 ? 1 : 1.3} arrival={before && !before.vehicle ? before.line : undefined} />
            <Passage chapter={chapter} tint={next ? next.accent : sceneAccent.research} />
          </Fragment>
        );
      })}
      <Research />
      <Reach />
      <StoryRail />
    </>
  );
}
