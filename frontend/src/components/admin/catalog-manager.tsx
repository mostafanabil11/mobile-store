"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { adminApi } from "@/lib/admin-api";
import { CATEGORY_LABELS, cn } from "@/lib/format";
import { CATEGORIES, type CatalogDevice, type CatalogModelInput, type Category } from "@/lib/types";
import { CloseIcon, SearchIcon } from "../ui/icons";
import { ImageUploader } from "./image-uploader";
import { Button, Card, CardHeader, Field, Input, Notice, PageHeader, Select } from "./ui";

const EMPTY: CatalogModelInput = {
  name: "",
  category: "iphone",
  released: "",
  storageOptions: [],
  colors: [],
  specs: [],
  images: [],
};

const toInput = (d: CatalogDevice): CatalogModelInput => ({
  name: d.name,
  category: d.category,
  released: d.released ?? "",
  storageOptions: d.storageOptions,
  colors: d.colors,
  specs: d.specs,
  images: d.images,
});

/** Admin → Catalog: the Apple models used by "Start from a model" when adding products. */
export function CatalogManager() {
  const [models, setModels] = useState<CatalogDevice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<Category | "">("");
  /** slug being edited, "new" for a new model, null for nothing selected. */
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    adminApi
      .catalogModels()
      .then(setModels)
      .catch((e: Error) => setError(e.message));
  }, []);

  const visible = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    return (models ?? []).filter(
      (m) => (!category || m.category === category) && terms.every((t) => m.name.toLowerCase().includes(t)),
    );
  }, [models, q, category]);

  const current = selected && selected !== "new" ? models?.find((m) => m.slug === selected) : undefined;

  function saved(model: CatalogDevice, previousSlug?: string) {
    // Show the change right away, then reload so the list keeps the server's order (category, newest first).
    setModels((list) => (list ?? []).map((m) => (m.slug === (previousSlug ?? model.slug) ? model : m)));
    setSelected(model.slug);
    adminApi.catalogModels().then(setModels).catch(() => {});
  }

  function removed(slug: string) {
    setModels((list) => (list ?? []).filter((m) => m.slug !== slug));
    setSelected(null);
  }

  return (
    <>
      <PageHeader
        title="Catalog"
        description="Apple models used by “Start from a model” when you add a product. Add new releases here."
        action={
          <Button type="button" onClick={() => setSelected("new")}>
            Add model
          </Button>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <Card className="overflow-hidden lg:sticky lg:top-6 lg:self-start">
          <div className="space-y-3 border-b border-line-soft p-4">
            <label className="relative block">
              <SearchIcon size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search models" className="pl-10" />
            </label>
            <Select value={category} onChange={(e) => setCategory(e.target.value as Category | "")}>
              <option value="">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
          </div>
          <ul className="max-h-[60vh] overflow-y-auto p-1.5 lg:max-h-[calc(100vh-260px)]">
            {!models && !error && <li className="skeleton m-2 h-40 rounded-xl" />}
            {models && visible.length === 0 && <li className="px-3 py-6 text-center text-[13px] text-muted">No models</li>}
            {visible.map((m) => (
              <li key={m.slug}>
                <button
                  type="button"
                  onClick={() => setSelected(m.slug)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-bg-soft",
                    selected === m.slug && "bg-bg-soft",
                  )}
                >
                  <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-bg-soft">
                    {m.images[0] && (
                      <Image src={m.images[0]} alt="" fill unoptimized sizes="40px" className="object-contain p-0.5 mix-blend-multiply" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">{m.name}</span>
                    <span className="block truncate text-[12px] text-muted">
                      {CATEGORY_LABELS[m.category]}
                      {m.released ? ` · ${m.released}` : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {models && (
            <p className="border-t border-line-soft px-4 py-2.5 text-[12px] text-faint">
              {models.length} models · {models.filter((m) => m.images.length).length} with photos
            </p>
          )}
        </Card>

        {selected ? (
          <ModelEditor
            key={selected}
            model={current}
            onSaved={saved}
            onDeleted={removed}
            onCancel={() => setSelected(null)}
          />
        ) : (
          <Card className="grid min-h-64 place-items-center p-10 text-center">
            <p className="max-w-sm text-[14px] text-muted">
              Pick a model to edit its storage options, colours, specs and photos, or add a new one.
            </p>
          </Card>
        )}
      </div>
    </>
  );
}

function ModelEditor({
  model,
  onSaved,
  onDeleted,
  onCancel,
}: {
  model?: CatalogDevice;
  onSaved: (m: CatalogDevice, previousSlug?: string) => void;
  onDeleted: (slug: string) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<CatalogModelInput>(model ? toInput(model) : EMPTY);
  const [storageText, setStorageText] = useState(form.storageOptions.join(", "));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const set = <K extends keyof CatalogModelInput>(key: K, value: CatalogModelInput[K]) => {
    setDone(false);
    setForm((f) => ({ ...f, [key]: value }));
  };
  const isWatch = form.category === "watch";

  async function save() {
    setError(null);
    if (!form.name.trim()) return setError("Name is required.");
    const body: CatalogModelInput = {
      ...form,
      name: form.name.trim(),
      released: form.released?.trim() || null,
      storageOptions: storageText
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean),
      colors: form.colors.filter((c) => c.name.trim()).map((c) => ({ name: c.name.trim(), hex: c.hex || undefined })),
      specs: form.specs.filter((s) => s.label.trim() && s.value.trim()),
    };
    setSaving(true);
    try {
      const result = model ? await adminApi.updateCatalogModel(model.slug, body) : await adminApi.createCatalogModel(body);
      onSaved(result, model?.slug);
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!model || !confirm(`Delete ${model.name} from the catalog? Products already listed are not affected.`)) return;
    setSaving(true);
    try {
      await adminApi.deleteCatalogModel(model.slug);
      onDeleted(model.slug);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title={model ? model.name : "New model"}
          description={model ? "Changes apply to new products made from this model." : "For example a new iPhone release."}
          action={
            <div className="flex gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
                Close
              </Button>
              <Button type="button" size="sm" loading={saving} onClick={save}>
                {model ? "Save" : "Add model"}
              </Button>
            </div>
          }
        />
        <div className="grid gap-4 p-6 sm:grid-cols-2">
          {error && (
            <div className="sm:col-span-2">
              <Notice tone="error">{error}</Notice>
            </div>
          )}
          {done && (
            <div className="sm:col-span-2">
              <Notice tone="success">Saved.</Notice>
            </div>
          )}
          <Field label="Name" className="sm:col-span-2">
            <Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="iPhone 18 Pro" />
          </Field>
          <Field label="Category">
            <Select value={form.category} onChange={(e) => set("category", e.target.value as Category)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Released" hint="Shown in the list; newest models appear first in search">
            <Input value={form.released ?? ""} onChange={(e) => set("released", e.target.value)} placeholder="September 2026" />
          </Field>
          <Field
            label={isWatch ? "Case sizes" : "Storage options"}
            hint="Separate with commas"
            className="sm:col-span-2"
          >
            <Input
              value={storageText}
              onChange={(e) => {
                setDone(false);
                setStorageText(e.target.value);
              }}
              placeholder={isWatch ? "42mm, 46mm" : "256GB, 512GB, 1TB"}
            />
          </Field>
        </div>
      </Card>

      <Card>
        <CardHeader title="Colours" description="The colour choices shown when adding a product of this model." />
        <div className="space-y-2 p-6">
          {form.colors.map((c, i) => (
            <div key={i} className="flex gap-2">
              <label className="relative h-10 w-12 shrink-0 cursor-pointer overflow-hidden rounded-xl ring-1 ring-line">
                <span className="absolute inset-0" style={{ background: c.hex || "#f5f5f7" }} />
                <input
                  type="color"
                  value={c.hex || "#c9c9ce"}
                  onChange={(e) => set("colors", form.colors.map((x, j) => (j === i ? { ...x, hex: e.target.value } : x)))}
                  className="absolute inset-0 cursor-pointer opacity-0"
                  aria-label={`Swatch for ${c.name || "colour"}`}
                />
              </label>
              <Input
                value={c.name}
                placeholder="Deep Blue"
                onChange={(e) => set("colors", form.colors.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
              />
              <RemoveButton label="Remove colour" onClick={() => set("colors", form.colors.filter((_, j) => j !== i))} />
            </div>
          ))}
          <Button type="button" variant="secondary" size="sm" onClick={() => set("colors", [...form.colors, { name: "" }])}>
            + Add colour
          </Button>
        </div>
      </Card>

      <Card>
        <CardHeader title="Specs" description="Copied onto the product; you can still edit them per product." />
        <div className="space-y-2 p-6">
          {form.specs.map((s, i) => (
            <div key={i} className="flex gap-2">
              <Input
                value={s.label}
                placeholder="Chip"
                className="w-40"
                onChange={(e) => set("specs", form.specs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
              />
              <Input
                value={s.value}
                placeholder="A19 Pro"
                onChange={(e) => set("specs", form.specs.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
              />
              <RemoveButton label="Remove spec" onClick={() => set("specs", form.specs.filter((_, j) => j !== i))} />
            </div>
          ))}
          <Button type="button" variant="secondary" size="sm" onClick={() => set("specs", [...form.specs, { label: "", value: "" }])}>
            + Add spec
          </Button>
        </div>
      </Card>

      <Card>
        <CardHeader title="Photos" description="Used for new products of this model that don't have photos yet." />
        <div className="p-6">
          <ImageUploader value={form.images} onChange={(urls) => set("images", urls)} />
        </div>
      </Card>

      {model && (
        <div className="flex justify-end">
          <Button type="button" variant="danger" size="sm" onClick={remove} disabled={saving}>
            Delete model
          </Button>
        </div>
      )}
    </div>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" aria-label={label} className="w-10 shrink-0 px-0" onClick={onClick}>
      <CloseIcon size={16} />
    </Button>
  );
}
