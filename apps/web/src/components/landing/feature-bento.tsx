import {
  AlertTriangle,
  Repeat,
  SmartphoneNfc,
  TrendingUp,
  Users,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { RadarCard, UpiCard } from "./bento-cards";
import { type Period, type RailData, type RailId, RAILS } from "./bento-data";
import { AutopilotCard, DeltaCard, TripSplitCard } from "./bento-small-cards";

export function FeatureBento() {
  const [mobileTab, setMobileTab] = useState<number>(0);

  const [selectedRail, setSelectedRail] = useState<RailId>("gpay");
  const activeRailData: RailData =
    RAILS.find((r) => r.id === selectedRail) ?? RAILS[0]!;

  const [budgetSpend, setBudgetSpend] = useState<number>(6800);

  const [isSettled, setIsSettled] = useState<boolean>(false);

  const [isAutopilotOn, setIsAutopilotOn] = useState<boolean>(true);

  const [activePeriod, setActivePeriod] = useState<Period>("Month");

  const mobileTabs = [
    { label: "UPI & Cash", icon: SmartphoneNfc },
    { label: "Pacing Radar", icon: AlertTriangle },
    { label: "Trip Split", icon: Users },
    { label: "Autopilot", icon: Repeat },
    { label: "Net Delta", icon: TrendingUp },
  ];

  const renderUpiCard = () => (
    <UpiCard
      activeRailData={activeRailData}
      selectedRail={selectedRail}
      setSelectedRail={setSelectedRail}
    />
  );
  const renderRadarCard = () => (
    <RadarCard budgetSpend={budgetSpend} setBudgetSpend={setBudgetSpend} />
  );
  const renderTripSplitCard = () => (
    <TripSplitCard isSettled={isSettled} setIsSettled={setIsSettled} />
  );
  const renderAutopilotCard = () => (
    <AutopilotCard
      isAutopilotOn={isAutopilotOn}
      setIsAutopilotOn={setIsAutopilotOn}
    />
  );
  const renderDeltaCard = () => (
    <DeltaCard activePeriod={activePeriod} setActivePeriod={setActivePeriod} />
  );

  return (
    <div className="w-full">
      <div className="block md:hidden">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-border/80 bg-card/80 p-1.5 backdrop-blur-md shadow-xs mb-4">
          {mobileTabs.map((tab, idx) => {
            const Icon = tab.icon;
            const isTabActive = mobileTab === idx;
            return (
              <button
                key={tab.label}
                type="button"
                onClick={() => setMobileTab(idx)}
                className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-all cursor-pointer ${
                  isTabActive
                    ? "bg-primary text-primary-foreground shadow-sm scale-[1.02]"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                }`}
              >
                <Icon className="size-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={mobileTab}
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.2 }}
          >
            {mobileTab === 0 && renderUpiCard()}
            {mobileTab === 1 && renderRadarCard()}
            {mobileTab === 2 && renderTripSplitCard()}
            {mobileTab === 3 && renderAutopilotCard()}
            {mobileTab === 4 && renderDeltaCard()}
          </motion.div>
        </AnimatePresence>

        <div className="mt-3 flex items-center justify-center gap-1.5 text-center text-[11px] font-medium text-muted-foreground">
          <span>Tap tabs above to test every feature simulator</span>
        </div>
      </div>

      <div className="hidden md:flex flex-col gap-6">
        <div className="grid gap-6 md:grid-cols-12 items-stretch">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="md:col-span-7"
          >
            {renderUpiCard()}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
            className="md:col-span-5"
          >
            {renderRadarCard()}
          </motion.div>
        </div>

        <div className="grid gap-6 md:grid-cols-3 items-stretch">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.15 }}
          >
            {renderTripSplitCard()}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2 }}
          >
            {renderAutopilotCard()}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.25 }}
          >
            {renderDeltaCard()}
          </motion.div>
        </div>
      </div>
    </div>
  );
}
