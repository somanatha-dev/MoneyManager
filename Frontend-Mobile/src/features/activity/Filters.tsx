import { Button, Buttons } from '@/components/buttons'
import { DateField, Field, FieldRow, FindField, Form, Select } from '@/components/fields'
import { Sheet } from '@/components/Sheet'
import { during, earlier, findMatches, lastDay, levels, names } from '@/domain/model.js'
import { initialFilters, useApp } from '@/state/app'
import type { Option } from '@/state/sheets'
import type { Filters as FilterValues } from '@/types'

/** Narrows the list in Activity. It changes behind the sheet as you choose. */
export function Filters() {
  const { db, today, month, filters, setFilters, prefs, close } = useApp()
  const set = (name: keyof FilterValues, value: string) => setFilters({ ...filters, [name]: value })
  const bills = [...new Map(db.bills.map((bill) => [bill.group, bill.name]))]
  const lists: [name: 'type' | 'cat' | 'level' | 'bill', title: string, all: string, options: Option[]][] = [
    ['type', 'Type', 'All types', Object.entries(names).map(([value, title]) => ({ value, title }))],
    ['cat', 'Category', 'All categories', db.cats.map((cat) => ({ value: cat.id, title: cat.name }))],
    ['level', 'How necessary', 'Any', levels.map((title, i) => ({ value: String(i), title }))],
    ['bill', 'Bill', 'All bills', bills.map(([value, title]) => ({ value, title }))],
  ]
  const field = ([name, title, all, options]: (typeof lists)[number]) => (
    <Field key={name} label={title} style={{ flex: 1 }}>
      <Select
        label={title}
        value={String(filters[name])}
        options={[{ value: '', title: all }, ...options]}
        change={(value) => set(name, value)}
      />
    </Field>
  )
  const found = findMatches(
    during(db.rows, filters.from || month + '-01', filters.to || earlier(today, lastDay(month))),
    db,
    filters,
    prefs.hidden
  ).length
  return (
    <Sheet
      title="Find entries"
      footer={
        <Buttons>
          <Button grow onPress={() => setFilters(initialFilters)}>
            Clear all
          </Button>
          <Button grow tone="primary" onPress={() => close()}>
            {found === 1 ? 'Show 1 entry' : `Show ${found} entries`}
          </Button>
        </Buttons>
      }
    >
      <Form>
        <FindField label="Search notes, amounts or categories" value={filters.q} change={(q) => set('q', q)} />
        <FieldRow>{lists.slice(0, 2).map(field)}</FieldRow>
        <FieldRow>{lists.slice(2).map(field)}</FieldRow>
        <FieldRow>
          <Field label="From" style={{ flex: 1 }}>
            <DateField
              label="From"
              short
              optional
              value={filters.from}
              max={filters.to || today}
              change={(day) => set('from', day)}
            />
          </Field>
          <Field label="To" style={{ flex: 1 }}>
            <DateField
              label="To"
              short
              optional
              value={filters.to}
              min={filters.from || undefined}
              max={today}
              change={(day) => set('to', day)}
            />
          </Field>
        </FieldRow>
      </Form>
    </Sheet>
  )
}
