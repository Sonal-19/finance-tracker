import { SCENE_KEYS, type SceneName } from "$/lib/utils/festivals";
import { Sparkles } from "lucide-react";

import { SectionCard } from "@/components/app/section-card";
import { playChristmasScene } from "@/components/christmas-scene/christmas-scene";
import { playFestival } from "@/components/festival-scene/festival-scene";
import { withForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";

import { systemConfigOptions } from "./system-config-sections";

type SceneKey = (typeof SCENE_KEYS)[SceneName];

const SCENES: Record<
  SceneName,
  { title: string; hint: string; preview: () => Promise<void> }
> = {
  christmas: {
    title: "Christmas scene",
    hint: "3D Christmas trees rise from the bottom corners, gifts pop up between them, snow falls and Santa flies across in his sleigh to wave.",
    preview: () => playChristmasScene(true),
  },
  new_year: {
    title: "New Year scene",
    hint: "The screen dims to a night sky, fireworks burst, confetti shoots up and “Happy New Year” pops up with the year.",
    preview: () => playFestival("new_year", true),
  },
  diwali: {
    title: "Diwali scene",
    hint: "A warm night sky, a row of diyas lighting up, flower-pot fountains and fireworks, and “Happy Diwali”.",
    preview: () => playFestival("diwali", true),
  },
  holi: {
    title: "Holi scene",
    hint: "Clouds of coloured powder burst all over the screen and “Happy Holi” pops up in rainbow colours.",
    preview: () => playFestival("holi", true),
  },
  eid: {
    title: "Eid scene",
    hint: "A night sky with a crescent moon, twinkling stars and golden fireworks, and “Eid Mubarak”.",
    preview: () => playFestival("eid", true),
  },
};

/** The order the cards appear in. */
export const SCENE_CARDS: SceneName[] = [
  "christmas",
  "new_year",
  "diwali",
  "holi",
  "eid",
];

/** A dashboard scene's card (SYSTEM_CONFIG.CHRISTMAS_SCENE / NEW_YEAR_SCENE):
 * the switch, its optional days and a Preview. */
export const SceneSection = withForm({
  ...systemConfigOptions,
  props: { scene: "christmas" as SceneName },
  render: function Render({ form, scene: name }) {
    const { title, hint, preview } = SCENES[name];
    const scene: SceneKey = SCENE_KEYS[name];
    const start = `config.${scene}.START_DATE` as const;
    return (
      <SectionCard
        title={title}
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void preview()}
          >
            <Sparkles /> Preview
          </Button>
        }
      >
        <div className="space-y-4">
          <form.AppField name={`config.${scene}.ENABLED`}>
            {(f) => (
              <f.SwitchField
                className="items-start p-0"
                label="Play on the dashboard"
                hint={`${hint} Plays each time someone opens their dashboard (web and both apps). When several are on, the one that started last plays.`}
              />
            )}
          </form.AppField>
          <div className="grid gap-4 sm:grid-cols-2">
            <form.AppField name={start}>
              {(f) => <f.DateField label="From" hint="Empty = from now" />}
            </form.AppField>
            <form.AppField
              name={`config.${scene}.END_DATE`}
              validators={{
                onChangeListenTo: [start],
                onChange: ({ value, fieldApi }) => {
                  const from = fieldApi.form.getFieldValue(start);
                  return from && value && value < from
                    ? "Ends before it starts"
                    : undefined;
                },
              }}
            >
              {(f) => <f.DateField label="Until" hint="Empty = no end" />}
            </form.AppField>
          </div>
        </div>
      </SectionCard>
    );
  },
});
