import { useMemo } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useFabTypeNames } from '@/hooks/use-fab-type-names';
import { FabTimeFilterValues, SIDE_LABELS, StageInfo, StageSide } from '@/lib/time-in-stage';
import { useGetAccountsQuery } from '@/store/api/job';

interface FabTimeFiltersProps {
  value: FabTimeFilterValues;
  onChange: (value: FabTimeFilterValues) => void;
  /** The stages the report knows about (from its API response). */
  stages: StageInfo[];
  /** Sides offered. The SLA report only checks Job-side and Shop-side stages. */
  sides?: StageSide[];
  hideAccount?: boolean;
}

/** Account, FAB type, stage and side filters shared by the Time in Stage and SLA Delays reports. */
export function FabTimeFilters({ value, onChange, stages, sides = ['job', 'shop'], hideAccount }: FabTimeFiltersProps) {
  const { data: accountsData } = useGetAccountsQuery();
  const fabTypes = useFabTypeNames();
  const accounts = useMemo(() => {
    const list = Array.isArray(accountsData) ? accountsData : [];
    return [...list].filter((account) => account?.name).sort((a, b) => a.name.localeCompare(b.name));
  }, [accountsData]);
  const stageOptions = stages.filter((stage) => sides.includes(stage.side));
  const set = (patch: Partial<FabTimeFilterValues>) => onChange({ ...value, ...patch });

  return (
    <>
      {!hideAccount && (
        <Select value={value.account} onValueChange={(account) => set({ account })}>
          <SelectTrigger className="w-[190px] h-[34px]" aria-label="Account">
            <SelectValue placeholder="Account" />
          </SelectTrigger>
          <SelectContent className="max-h-[280px]">
            <SelectItem value="all">All accounts</SelectItem>
            {accounts.map((account) => (
              <SelectItem key={account.id} value={String(account.id)}>{account.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <Select value={value.fabType} onValueChange={(fabType) => set({ fabType })}>
        <SelectTrigger className="w-[150px] h-[34px]" aria-label="FAB type">
          <SelectValue placeholder="FAB type" />
        </SelectTrigger>
        <SelectContent className="max-h-[280px]">
          <SelectItem value="all">All FAB types</SelectItem>
          {fabTypes.map((name) => (
            <SelectItem key={name} value={name}>{name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={value.side} onValueChange={(side) => set({ side: side as FabTimeFilterValues['side'], stage: 'all' })}>
        <SelectTrigger className="w-[130px] h-[34px]" aria-label="Side">
          <SelectValue placeholder="Side" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Both sides</SelectItem>
          {sides.map((side) => (
            <SelectItem key={side} value={side}>{SIDE_LABELS[side]}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={value.stage} onValueChange={(stage) => set({ stage })}>
        <SelectTrigger className="w-[180px] h-[34px]" aria-label="Stage">
          <SelectValue placeholder="Stage" />
        </SelectTrigger>
        <SelectContent className="max-h-[280px]">
          <SelectItem value="all">All stages</SelectItem>
          {stageOptions
            .filter((stage) => value.side === 'all' || stage.side === value.side)
            .map((stage) => (
              <SelectItem key={stage.key} value={stage.key}>{stage.label}</SelectItem>
            ))}
        </SelectContent>
      </Select>
    </>
  );
}
