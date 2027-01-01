// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { useState } from "react";
import { Field } from "../../shared/design-system/ui/Field";
import { Input } from "../../shared/design-system/ui/Input";
import { Select } from "../../shared/design-system/ui/Select";
import {
  ANY_PAGERDUTY,
  FILTER_MODES,
  names,
  PAGERDUTY_EVENTS,
  type PagerDutyFilter,
  pagerDutyFilter,
  parsePagerDutyFilter,
  URGENCIES,
} from "./pagerduty-filter";
import { choices, CodeField } from "./fields";
import styles from "./Webhooks.module.css";

type Mode = "pagerduty" | "custom";

export function FilterEditor({
  value,
  disabled = false,
  onChange,
}: {
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  useUiLanguage();

  const parsed = parsePagerDutyFilter(value);
  const [mode, setMode] = useState<Mode>(parsed ? "pagerduty" : "custom");
  const [filter, setFilter] = useState(parsed ?? ANY_PAGERDUTY);
  const [services, setServices] = useState(filter.services.join(", "));
  const [teams, setTeams] = useState(filter.teams.join(", "));

  function update(change: Partial<PagerDutyFilter>) {
    const next = { ...filter, ...change };
    setFilter(next);
    onChange(pagerDutyFilter(next));
  }

  function switchMode(next: Mode) {
    setMode(next);
    if (next === "pagerduty") update({});
  }

  const modes = (
    <Select
      label={uiT("Filter by")}
      variant="field"
      value={mode}
      disabled={disabled}
      groups={choices(FILTER_MODES)}
      onValueChange={(next) => switchMode(next as Mode)}
    />
  );
  if (mode === "custom")
    return (
      <>
        {modes}
        <CodeField
          label={uiT("Filter")}
          description={uiT("A CEL expression over event and payload, such as event.provider == \"pagerduty\".")}
          value={value}
          disabled={disabled}
          onChange={onChange}
        />
      </>
    );
  return (
    <>
      {modes}
      <Select
        label={uiT("Events")}
        variant="field"
        value={filter.events}
        disabled={disabled}
        groups={choices(PAGERDUTY_EVENTS)}
        onValueChange={(events) => update({ events })}
      />
      <Field
        label={uiT("Services")}
        description={uiT("PagerDuty service names or IDs, comma separated. Leave empty for every service.")}
      >
        <Input
          value={services}
          disabled={disabled}
          onValueChange={(text) => {
            setServices(text);
            update({ services: names(text) });
          }}
        />
      </Field>
      <Field
        label={uiT("Teams")}
        description={uiT("PagerDuty team names or IDs, comma separated. Leave empty for every team.")}
      >
        <Input
          value={teams}
          disabled={disabled}
          onValueChange={(text) => {
            setTeams(text);
            update({ teams: names(text) });
          }}
        />
      </Field>
      <Select
        label={uiT("Urgency")}
        variant="field"
        value={filter.urgency}
        disabled={disabled}
        groups={choices(URGENCIES)}
        onValueChange={(urgency) =>
          update({ urgency: urgency as PagerDutyFilter["urgency"] })
        }
      />
      <code className={styles.preview}>{value}</code>
    </>
  );
}
