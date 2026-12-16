import { useState, type FormEvent } from 'react';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { ConfirmDialog } from '../../components/admin/ConfirmDialog';
import { DataTable, sortRows, type Column, type SortState } from '../../components/admin/DataTable';
import {
  DateRangeField,
  isRangeInvalid,
  type DateRange,
} from '../../components/admin/DateRangeField';
import { Select, TextArea, TextInput } from '../../components/admin/FormFields';
import { MultiSelect } from '../../components/admin/MultiSelect';
import { pageSlice } from '../../components/admin/Pagination';
import { SearchBox } from '../../components/admin/SearchBox';
import { ActiveBadge, OrderStatusBadge, StatusBadge } from '../../components/admin/StatusBadge';
import { Button } from '../../components/ui/Button';
import { Checkbox } from '../../components/ui/Checkbox';
import { useToast } from '../../hooks/useToast';
import type { OrderStatus } from '../../types';
import { orderStatusLabel } from '../../utils/orders';

/*
 * Development-only page (route registered only in `vite` dev mode, not in the side menu):
 * shows every Admin UI kit piece (T-11.2) with sample data, so they can be checked by
 * keyboard and screen reader before the real screens (T-11.3 onwards) use them.
 */

interface SampleOrder {
  id: string;
  customer: string;
  date: string;
  total: number;
  status: OrderStatus;
}

const statuses = Object.keys(orderStatusLabel) as OrderStatus[];
const customers = ['John Smith', 'Priya Sharma', 'Aarav Mehta', 'Meera Iyer', 'Rahul Verma'];
const sampleOrders: SampleOrder[] = Array.from({ length: 23 }, (_, i) => ({
  id: `BW-${1001 + i}`,
  customer: customers[i % customers.length],
  date: `2026-12-${String((i % 14) + 1).padStart(2, '0')}`,
  total: 149 + ((i * 137) % 900),
  status: statuses[i % statuses.length],
}));

const columns: Column<SampleOrder>[] = [
  { key: 'id', header: 'Order', cell: (o) => o.id, sortable: true, rowHeader: true },
  { key: 'customer', header: 'Customer', cell: (o) => o.customer, sortable: true },
  {
    key: 'date',
    header: 'Date',
    cell: (o) => o.date,
    sortable: true,
    className: 'whitespace-nowrap',
  },
  { key: 'status', header: 'Status', cell: (o) => <OrderStatusBadge status={o.status} /> },
  { key: 'total', header: 'Total', cell: (o) => `₹${o.total}`, sortable: true, align: 'end' },
];

const sortValue = (o: SampleOrder, key: string) => o[key as keyof SampleOrder];

const writerOptions = [
  'Aditi Rao',
  'Daniel Brooks',
  'Elena Petrova',
  'Farhan Qureshi',
  'Grace Liu',
  'Hiro Tanaka',
].map((w) => ({ value: w.toLowerCase().replace(/\s+/g, '-'), label: w }));

function TableDemo() {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortState>({ key: 'date', direction: 'desc' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [state, setState] = useState<'data' | 'loading' | 'reloading' | 'error' | 'empty'>('data');

  const needle = search.toLowerCase();
  const filtered =
    state === 'empty'
      ? []
      : sortRows(
          sampleOrders.filter(
            (o) =>
              !needle ||
              o.id.toLowerCase().includes(needle) ||
              o.customer.toLowerCase().includes(needle),
          ),
          sort,
          sortValue,
        );

  return (
    <section aria-labelledby="kit-table" className="flex flex-col gap-3">
      <h2 id="kit-table" className="text-heading text-fg">
        Data table
      </h2>
      <fieldset className="flex flex-wrap gap-4 text-body">
        <legend className="sr-only">Table state</legend>
        {(['data', 'loading', 'reloading', 'error', 'empty'] as const).map((s) => (
          <label key={s} className="flex items-center gap-2 text-fg">
            <input
              type="radio"
              name="kit-table-state"
              className="accent-primary"
              checked={state === s}
              onChange={() => setState(s)}
            />
            {s[0].toUpperCase() + s.slice(1)}
          </label>
        ))}
      </fieldset>
      <DataTable
        caption="Sample orders"
        showCaption
        columns={columns}
        rows={state === 'loading' ? undefined : pageSlice(filtered, page, pageSize)}
        rowKey={(o) => o.id}
        sort={sort}
        onSortChange={(s) => {
          setSort(s);
          setPage(1);
        }}
        loading={state === 'loading' || state === 'reloading'}
        error={state === 'error' ? new Error('demo') : undefined}
        onRetry={() => setState('data')}
        emptyMessage={search ? `No orders match “${search}”.` : 'There are no orders yet.'}
        toolbar={
          <SearchBox
            label="Search orders"
            value={search}
            onSearch={(v) => {
              setSearch(v);
              setPage(1);
            }}
            className="w-full sm:w-72"
          />
        }
        pagination={{
          page,
          pageSize,
          total: filtered.length,
          onPageChange: setPage,
          onPageSizeChange: (s) => {
            setPageSize(s);
            setPage(1);
          },
          itemLabel: 'orders',
        }}
      />
    </section>
  );
}

interface FormErrors {
  title?: string;
  category?: string;
  writers?: string;
  description?: string;
}

function FormDemo() {
  const { showToast } = useToast();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [writers, setWriters] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [range, setRange] = useState<DateRange>({ from: '', to: '' });
  const [errors, setErrors] = useState<FormErrors>({});

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: FormErrors = {};
    if (!title.trim()) next.title = 'Enter a title.';
    if (!category) next.category = 'Choose a category.';
    if (writers.length === 0) next.writers = 'Choose at least one writer.';
    if (description.trim().length < 20) next.description = 'Write at least 20 characters.';
    setErrors(next);
    if (Object.keys(next).length > 0 || isRangeInvalid(range)) {
      showToast({ tone: 'error', message: 'Please fix the highlighted fields.' });
      return;
    }
    showToast({ title: 'Saved', message: `“${title.trim()}” was saved (demo only).` });
  };

  return (
    <section aria-labelledby="kit-form" className="flex flex-col gap-3">
      <h2 id="kit-form" className="text-heading text-fg">
        Form fields
      </h2>
      <form
        noValidate
        onSubmit={submit}
        className="grid max-w-3xl gap-6 bg-layer p-6 md:grid-cols-2"
      >
        <TextInput
          label="Title"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={errors.title}
          hint="Shown on the product page."
        />
        <Select
          label="Category"
          required
          placeholder="Choose a category"
          options={[
            { value: 'fiction', label: 'Fiction' },
            { value: 'science', label: 'Science' },
            { value: 'history', label: 'History' },
          ]}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          error={errors.category}
        />
        <MultiSelect
          label="Writers"
          required
          filterable
          options={writerOptions}
          value={writers}
          onChange={setWriters}
          error={errors.writers}
          placeholder="Choose writers"
          className="md:col-span-2"
        />
        <TextArea
          label="Description"
          required
          maxLength={300}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          error={errors.description}
          className="md:col-span-2"
        />
        <DateRangeField
          label="Sale period"
          value={range}
          onChange={setRange}
          className="md:col-span-2"
        />
        <div className="md:col-span-2">
          <Button type="submit">Save</Button>
        </div>
      </form>
    </section>
  );
}

function DialogDemo() {
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [fail, setFail] = useState(false);
  const [error, setError] = useState<string>();

  const confirm = () => {
    setBusy(true);
    setError(undefined);
    setTimeout(() => {
      setBusy(false);
      if (fail) {
        setError('The order could not be cancelled. Please try again.');
        return;
      }
      setOpen(false);
      setReason('');
      showToast({ message: 'Order BW-1001 was cancelled (demo only).' });
    }, 800);
  };

  return (
    <section aria-labelledby="kit-dialog" className="flex flex-col items-start gap-3">
      <h2 id="kit-dialog" className="text-heading text-fg">
        Confirm dialog and toasts
      </h2>
      <Checkbox
        label="Make the action fail"
        checked={fail}
        onChange={(e) => setFail(e.target.checked)}
      />
      <div className="flex flex-wrap gap-2">
        <Button variant="danger" onClick={() => setOpen(true)}>
          Cancel order BW-1001
        </Button>
        <Button
          variant="secondary"
          onClick={() => showToast({ tone: 'info', message: 'Export started.' })}
        >
          Info toast
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            showToast({
              tone: 'error',
              title: 'Not saved',
              message: 'The server is not responding.',
            })
          }
        >
          Error toast
        </Button>
      </div>
      <ConfirmDialog
        open={open}
        title="Cancel order BW-1001?"
        message="The order will be cancelled and its stock returned. The customer is told by email."
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
        tone="danger"
        busy={busy}
        error={error}
        onConfirm={confirm}
        onCancel={() => {
          setOpen(false);
          setError(undefined);
        }}
      >
        <TextInput
          label="Reason"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          hint="Saved with the order history."
        />
      </ConfirmDialog>
    </section>
  );
}

export function AdminUiKitPage() {
  return (
    <div className="flex flex-col gap-10">
      <AdminPageHeader
        title="Admin UI kit"
        description="Development preview of the shared Admin Console pieces (T-11.2). Not shown in production."
      />
      <section aria-labelledby="kit-badges" className="flex flex-col gap-3">
        <h2 id="kit-badges" className="text-heading text-fg">
          Status badges
        </h2>
        <ul className="flex flex-wrap gap-2">
          {statuses.map((s) => (
            <li key={s}>
              <OrderStatusBadge status={s} />
            </li>
          ))}
          <li>
            <ActiveBadge active />
          </li>
          <li>
            <ActiveBadge active={false} />
          </li>
          <li>
            <StatusBadge label="Low stock" tone="warning" />
          </li>
        </ul>
      </section>
      <TableDemo />
      <FormDemo />
      <DialogDemo />
    </div>
  );
}
