"use client";

import * as React from "react";
import { Activity as ActivityIcon } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/shared/page-header";
import { SectionHeader } from "@/components/shared/section-header";
import { ActivityItem } from "@/components/shared/activity-item";
import { EmptyState } from "@/components/shared/empty-state";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import {
  MOCK_ACTIVITIES,
  type ActivityCategory,
} from "@/lib/mock-data";

type FilterValue = "all" | ActivityCategory;

const FILTERS: { value: FilterValue; label: string }[] = [
  { value: "all", label: "All" },
  { value: "automation", label: "Automations" },
  { value: "update", label: "Updates" },
  { value: "alert", label: "Alerts" },
  { value: "error", label: "Errors" },
];

export default function ActivityPage() {
  const [filter, setFilter] = React.useState<FilterValue>("all");

  const filtered = React.useMemo(() => {
    if (filter === "all") return MOCK_ACTIVITIES;
    return MOCK_ACTIVITIES.filter((item) => item.category === filter);
  }, [filter]);

  const deterministicCount = MOCK_ACTIVITIES.filter(
    (item) => item.aiCallsUsed === 0
  ).length;
  const aiCount = MOCK_ACTIVITIES.length - deterministicCount;

  return (
    <PageContainer className="space-y-8">
      <PageHeader
        meta={`${deterministicCount} deterministic · ${aiCount} AI-assisted`}
        badge="Mock Timeline"
        title="Activity"
        description="Chronological log of background rules, source synchronizations, and system events."
      />

      <div className="space-y-6">
        <div className="overflow-x-auto pb-1">
          <Tabs
            value={filter}
            onValueChange={(value) => setFilter(value as FilterValue)}
          >
            <TabsList className="h-auto flex-nowrap gap-1 bg-surface-subtle p-1">
              {FILTERS.map((tab) => (
                <TabsTrigger
                  key={tab.value}
                  value={tab.value}
                  className="min-h-10 px-3 text-xs sm:text-sm"
                >
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        <section aria-label="Activity events">
          <SectionHeader
            title={filter === "all" ? "All Events" : `${filter} events`}
            count={filtered.length}
          />
          {filtered.length === 0 ? (
            <EmptyState
              icon={ActivityIcon}
              title="No matching events"
              description="There are no recorded events in this category for the current preview window."
              action={
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setFilter("all")}
                  className="min-h-11"
                >
                  Show all activity
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-border border-y border-border">
              {filtered.map((event) => (
                <ActivityItem key={event.id} event={event} />
              ))}
            </div>
          )}
        </section>
      </div>
    </PageContainer>
  );
}
