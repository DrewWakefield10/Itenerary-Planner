"use client";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  CalendarClock,
  Coffee,
  LockKeyhole,
  LockKeyholeOpen,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Utensils,
} from "lucide-react";
import {
  directoryCategories,
  groupForBase,
  filterDirectory,
} from "@/lib/catalog/directory";
import {
  discoveryPlace,
  discoveryStop,
  type DiscoveryPlace,
} from "@/lib/discovery";
import { destination, peso } from "@/lib/destinations";
import { blankActivity, endTime, uid } from "@/lib/engine";
import {
  activityCostLabel,
  catalogActivity,
  catalogFitsDay,
  isTimed,
  manualBudgetTotals,
  manualDayWarnings,
  manualDefaults,
  misplaced,
  quickCatalogActivity,
  type ManualDraft,
} from "@/lib/manual-planning";
import {
  activitySchema,
  expenseCategories,
  planningWindowSchema,
  type Activity,
  type TripDay,
  type TripRequest,
} from "@/lib/trip";
import { PlaceCover } from "./place-cover";
import { SourceIndicator } from "./source-indicator";
import ConfirmDialog from "./confirm-dialog";
import { HoldButton, ProgressButton } from "./motion";
import { DayAssistPanel } from "./manual-suggestions";
import { updateActivityField } from "@/lib/activity-sources";

const TripMap = lazy(() => import("./trip-map"));

type Window = NonNullable<TripDay["windows"]>[number];
export type GapTarget = { dayId: string; windowId: string };
type BoardProps = {
  request: TripRequest;
  draft: ManualDraft;
  change: (draft: ManualDraft) => void;
  placeId?: string | null;
  closeIncoming?: () => void;
  editBasics?: () => void;
  suggest?: (target: GapTarget) => void;
  onDraftTrip?: () => void;
  draftBusy?: boolean;
};

export function ManualBudgetSummary({ draft }: { draft: ManualDraft }) {
  const totals = manualBudgetTotals(draft.days, draft.budget);
  return (
    <div className="manual-budget paper-note">
      <dl>
        <div>
          <dt>Estimated cost of what you’ve planned</dt>
          <dd>{peso(totals.planned)}</dd>
        </div>
        {draft.budget.additional !== null && (
          <div>
            <dt>Additional budget for suggestions</dt>
            <dd>{peso(draft.budget.additional)}</dd>
          </div>
        )}
        <div>
          <dt>Estimated trip subtotal</dt>
          <dd>{peso(totals.combined)}</dd>
        </div>
        {draft.budget.limit !== null && (
          <div>
            <dt>
              {draft.budget.limit - totals.planned < 0
                ? "Over your trip limit"
                : "Remaining under limit"}
            </dt>
            <dd>{peso(Math.abs(draft.budget.limit - totals.planned))}</dd>
          </div>
        )}
      </dl>
      <p className="fine-print">
        Whole-trip group totals in Philippine pesos.{" "}
        {totals.spentOnSuggestions > 0 &&
          `${peso(totals.spentOnSuggestions)} of accepted suggestions is already in planned costs. `}
        {totals.unknown
          ? `${totals.unknown} ${totals.unknown === 1 ? "activity has" : "activities have"} unknown costs. `
          : ""}
        Add transport, accommodation and other expenses as items when known.
      </p>
    </div>
  );
}

export function ManualBudgetFields({
  draft,
  change,
}: Pick<BoardProps, "draft" | "change">) {
  function update(key: keyof ManualDraft["budget"], value: string) {
    if (!value || (/^\d+$/.test(value) && Number(value) <= 10000000))
      change({
        ...draft,
        budget: { ...draft.budget, [key]: value ? Number(value) : null },
      });
  }
  return (
    <>
      <ManualBudgetSummary draft={draft} />
      <div className="form-grid manual-budget-fields">
        <label>
          Overall trip limit (₱)
          <input
            type="number"
            min="0"
            max="10000000"
            placeholder="Optional"
            value={draft.budget.limit ?? ""}
            onChange={(e) => update("limit", e.target.value)}
          />
        </label>
        <label>
          Additional budget for suggestions (₱)
          <input
            type="number"
            min="0"
            max="10000000"
            placeholder="Optional"
            value={draft.budget.additional ?? ""}
            onChange={(e) => update("additional", e.target.value)}
          />
        </label>
      </div>
    </>
  );
}

export function CatalogPreview({
  place,
  request,
  compact = false,
  children,
}: {
  place: DiscoveryPlace;
  request: TripRequest;
  compact?: boolean;
  children?: ReactNode;
}) {
  const stop = discoveryStop(place),
    fee = stop?.entryPrice;
  return (
    <article className={`manual-place ${compact ? "is-compact" : ""}`}>
      <PlaceCover place={place} variant="preview" />
      <div className="manual-place-body">
        <div className="manual-place-head">
          <h4>{place.name}</h4>
          <p className="fine-print">
            {place.category} ·{" "}
            {place.directory?.city_municipality ??
              destination(place.baseSlug)?.name}
          </p>
        </div>
        <p className={compact ? "manual-place-desc is-clamped" : ""}>
          {place.description}
        </p>
        <p className="fine-print manual-place-meta">
          {stop ? `~${stop.minutes} min` : "Duration unknown"} ·{" "}
          {fee?.amount == null
            ? "Cost unknown"
            : `${peso(fee.amount * (fee.basis === "person" ? request.adults + request.children : 1))} group est.`}
          {!compact && fee?.amount != null && (
            <>
              {" "}
              <SourceIndicator label="Entry price" source={fee.source} />
            </>
          )}
        </p>
        <div className="trip-toolbar manual-place-actions">
          {children}
          <Link
            className="text-link"
            href={`/discover/${place.id}`}
            target="_blank"
            rel="noopener"
          >
            Details ↗
          </Link>
        </div>
      </div>
    </article>
  );
}

function ActivityForm({
  initial,
  onSave,
  onClose,
  children,
}: {
  initial: Activity;
  onSave: (activity: Activity) => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [activity, setActivity] = useState(initial);
  const [time, setTime] = useState(
    initial.manual?.flexible ? "" : initial.start,
  );
  const [duration, setDuration] = useState(
    initial.manual?.durationUnknown ? "" : String(initial.duration),
  );
  const [cost, setCost] = useState(
    initial.manual?.price === "unknown" ? "" : String(initial.cost),
  );
  const [confirmed, setConfirmed] = useState(
    initial.manual?.price === "confirmed",
  );
  const [error, setError] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      className="editor-dialog manual-editor"
      ref={dialog}
      onCancel={onClose}
      aria-labelledby="manual-editor-title"
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const timing = updateActivityField(
            updateActivityField(activity, "start", time || "09:00"),
            "duration",
            duration ? Number(duration) : 60,
          );
          const value = updateActivityField(
            timing,
            "cost",
            cost ? Number(cost) : 0,
          );
          const priceChanged =
            cost !==
              (initial.manual?.price === "unknown"
                ? ""
                : String(initial.cost)) ||
            confirmed !== (initial.manual?.price === "confirmed");
          const parsed = activitySchema.safeParse({
            ...value,
            name: activity.name.trim(),
            manual: {
              ...activity.manual,
              flexible: !time,
              durationUnknown: !duration,
              price:
                cost === "" ? "unknown" : confirmed ? "confirmed" : "estimate",
              ...(priceChanged
                ? { entryUnknown: false, groupSizeAtEstimate: undefined }
                : {}),
            },
          });
          if (!parsed.success || (time && !duration)) {
            setError(
              "Enter a name, a duration of 15–720 minutes for a timed activity, and a valid whole-peso amount if known.",
            );
            return;
          }
          try {
            onSave(parsed.data);
          } catch (err) {
            setError(
              err instanceof Error
                ? err.message
                : "Could not save this activity.",
            );
          }
        }}
      >
        <h2 id="manual-editor-title">
          {initial.manual?.placeId ? "Plan this visit" : "Activity details"}
        </h2>
        {children}
        <label>
          Activity name
          <input
            autoFocus
            required
            maxLength={160}
            readOnly={!!activity.catalogStopId || !!activity.manual?.placeId}
            value={activity.name}
            onChange={(e) => setActivity({ ...activity, name: e.target.value })}
          />
        </label>
        <div className="form-grid">
          <label>
            Start time (optional)
            <input
              type="time"
              value={time}
              onChange={(e) => {
                setTime(e.target.value);
                if (e.target.value && !duration) setDuration("60");
              }}
            />
            {time && (
              <button
                type="button"
                className="text-link plain-button"
                onClick={() => setTime("")}
              >
                Clear time (make flexible)
              </button>
            )}
          </label>
          <label>
            Visit length in minutes
            <input
              type="number"
              min={15}
              max={720}
              placeholder="Optional (e.g. 60)"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
            />
          </label>
          <label>
            Group cost (₱)
            <input
              type="number"
              min={0}
              max={10000000}
              placeholder="Optional"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
            />
          </label>
          <label>
            Expense category
            <select
              value={activity.category}
              onChange={(e) =>
                setActivity({
                  ...activity,
                  category: e.target.value as Activity["category"],
                })
              }
            >
              {expenseCategories.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />{" "}
            Confirmed cost
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={activity.locked}
              onChange={(e) =>
                setActivity({ ...activity, locked: e.target.checked })
              }
            />{" "}
            Fixed commitment
          </label>
        </div>
        <label>
          Notes
          <textarea
            className="resize-none"
            maxLength={1500}
            value={activity.description}
            onChange={(e) =>
              setActivity(
                updateActivityField(activity, "description", e.target.value),
              )
            }
          />
        </label>
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        <div className="trip-toolbar">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="button" type="submit">
            Save activity
          </button>
        </div>
      </form>
    </dialog>
  );
}

function WindowForm({
  initial,
  save,
  cancel,
}: {
  initial: Window;
  save: (value: Window) => void;
  cancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    [window, setWindow] = useState(initial),
    [error, setError] = useState("");
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      className="editor-dialog"
      ref={ref}
      aria-labelledby="time-window-heading"
      onCancel={cancel}
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const parsed = planningWindowSchema.safeParse(window);
          if (!parsed.success) {
            setError("Enter a start and a later end time.");
            return;
          }
          try {
            save(parsed.data);
          } catch (err) {
            setError(
              err instanceof Error
                ? err.message
                : "Could not save this time block.",
            );
          }
        }}
      >
        <h2 id="time-window-heading">Block free time</h2>
        <p>Reserve hours you want to keep open for rest, transit, or downtime.</p>
        <div className="form-grid">
          <label>
            Start time
            <input
              type="time"
              value={window.start}
              onChange={(e) => setWindow({ ...window, start: e.target.value })}
            />
          </label>
          <label>
            End time
            <input
              type="time"
              value={window.end}
              onChange={(e) => setWindow({ ...window, end: e.target.value })}
            />
          </label>
          <label>
            How to treat this block
            <select
              value={window.intent}
              onChange={(e) =>
                setWindow({
                  ...window,
                  intent: e.target.value as Window["intent"],
                })
              }
            >
              <option value="free">Keep free (protect from suggestions)</option>
              <option value="open">Open to suggestions</option>
              <option value="unplanned">Unplanned</option>
            </select>
          </label>
        </div>
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        <div className="trip-toolbar">
          <button type="button" className="button secondary" onClick={cancel}>
            Cancel
          </button>
          <button className="button">Save free time</button>
        </div>
      </form>
    </dialog>
  );
}

export function ManualItinerary({
  request,
  draft,
  change,
  placeId,
  closeIncoming,
  editBasics,
  onDraftTrip,
  draftBusy,
}: BoardProps) {
  const [preview, setPreview] = useState<string | null>(null);
  const [editor, setEditor] = useState<Activity | null>(null);
  const [window, setWindow] = useState<Window | null>(null);
  const [error, setError] = useState("");
  const [snapshotDay, setSnapshotDay] = useState(-1);
  const [previewDay, setPreviewDay] = useState(-1);
  const [highlightId, setHighlightId] = useState("");
  const [status, setStatus] = useState("");
  const [undoSnapshot, setUndoSnapshot] = useState<TripDay[] | null>(null);
  const [sideTab, setSideTab] = useState<"places" | "map">("places");
  const [selectedMapPin, setSelectedMapPin] = useState("");
  const [showAssist, setShowAssist] = useState(false);

  const highlightTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  useEffect(() => () => globalThis.clearTimeout(highlightTimer.current), []);

  const announce = (id: string, message: string, previousDays?: TripDay[]) => {
    setHighlightId(id);
    setStatus(message);
    if (previousDays) setUndoSnapshot(previousDays);
    globalThis.clearTimeout(highlightTimer.current);
    highlightTimer.current = globalThis.setTimeout(() => {
      setHighlightId("");
    }, 2000);
    if (id) {
      requestAnimationFrame(() =>
        document.getElementById(`activity-${id}`)?.scrollIntoView({
          behavior: globalThis.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? "auto"
            : "smooth",
          block: "nearest",
        }),
      );
    }
  };

  const dayIndex = Math.min(draft.selectedDay, draft.days.length - 1);
  const day = draft.days[dayIndex];
  if (!day) return null;

  const currentPlace = discoveryPlace(preview || placeId || "");
  const activeDays = draft.days.slice(0, request.days);
  const visitDays = currentPlace
    ? activeDays.flatMap((candidate, index) =>
        catalogFitsDay(currentPlace.baseSlug, candidate) &&
        candidate.activities.length < 30
          ? [index]
          : [],
      )
    : [];
  const catalogIndex =
    [previewDay, dayIndex].find((index) => visitDays.includes(index)) ??
    visitDays[0];
  const showCatalog = dayIndex < request.days && !day.transfer;
  const baseName = destination(day.destination)?.name;

  const found = showCatalog
    ? filterDirectory({
        group: groupForBase(day.destination) ?? "all",
        category: draft.category,
        search: draft.search,
      }).filter((place) => catalogFitsDay(place.itinerary_base_slug, day))
    : [];

  const selectDay = (index: number) => ({
    ...draft,
    ...(draft.days[index]?.destination !== day.destination
      ? { search: "", category: "all" }
      : {}),
    selectedDay: index,
    page: 1,
  });

  const page = Math.min(draft.page, Math.max(1, Math.ceil(found.length / 6)));
  const updateDay = (next: TripDay) =>
    change({
      ...draft,
      days: draft.days.map((d, i) => (i === dayIndex ? next : d)),
    });

  const closePreview = () => {
    setPreview(null);
    setPreviewDay(-1);
    setError("");
    closeIncoming?.();
  };

  const alreadyInTrip = (place: DiscoveryPlace) => {
    const stop = discoveryStop(place);
    return draft.days.some((d) =>
      d.activities.some(
        (a) =>
          a.manual?.placeId === place.id ||
          (stop?.canonicalId && a.canonicalStopId === stop.canonicalId) ||
          (stop?.id && a.catalogStopId === stop.id),
      ),
    );
  };

  const quickAddPlace = (place: DiscoveryPlace) => {
    if (alreadyInTrip(place)) {
      setError(`${place.name} is already on your itinerary.`);
      return;
    }
    if (day.activities.length >= 30) {
      setError("This day is full. Move a stop or choose another day.");
      return;
    }
    try {
      const activity = quickCatalogActivity(place.id, request, day);
      const prevDays = draft.days;
      change({
        ...draft,
        days: draft.days.map((row, i) =>
          i === dayIndex
            ? { ...row, activities: [...row.activities, activity] }
            : row,
        ),
      });
      setError("");
      announce(
        activity.id,
        isTimed(activity)
          ? `Added ${place.name} at ${activity.start} on Day ${dayIndex + 1}.`
          : `Added ${place.name} (Flexible) to Day ${dayIndex + 1}.`,
        prevDays,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not add this place.",
      );
    }
  };

  const canMoveTo = (activity: Activity, candidate: TripDay) =>
    candidate.activities.length < 30 &&
    (!(activity.manual?.placeId || activity.catalogStopId) ||
      !misplaced(activity, candidate));

  const move = (activity: Activity, target: number) => {
    const chosen = activeDays[target];
    if (!chosen || !canMoveTo(activity, chosen)) {
      setError("Choose a day with room at the place’s destination.");
      return;
    }
    const prevDays = draft.days;
    change({
      ...draft,
      days: draft.days.map((d, i) =>
        i === target
          ? {
              ...d,
              activities: [
                ...d.activities,
                {
                  ...activity,
                  manual: {
                    ...activity.manual!,
                    base: chosen.transfer ? undefined : chosen.destination,
                  },
                },
              ],
            }
          : i === dayIndex
            ? {
                ...d,
                activities: d.activities.filter((a) => a.id !== activity.id),
              }
            : d,
      ),
    });
    setError("");
    announce("", `Moved ${activity.name} to Day ${target + 1}.`, prevDays);
  };

  const reorderActivity = (activityId: string, delta: -1 | 1) => {
    const idx = day.activities.findIndex((a) => a.id === activityId);
    const swapIdx = idx + delta;
    if (idx < 0 || swapIdx < 0 || swapIdx >= day.activities.length) return;
    const activities = [...day.activities];
    [activities[idx], activities[swapIdx]] = [
      activities[swapIdx],
      activities[idx],
    ];
    updateDay({ ...day, activities });
    announce(
      activityId,
      `Moved ${day.activities[idx].name} ${delta < 0 ? "up" : "down"}.`,
    );
  };

  const toggleLock = (activity: Activity) => {
    updateDay({
      ...day,
      activities: day.activities.map((a) =>
        a.id === activity.id ? { ...a, locked: !a.locked } : a,
      ),
    });
  };

  const removeActivity = (activity: Activity) => {
    const prevDays = draft.days;
    updateDay({
      ...day,
      activities: day.activities.filter((a) => a.id !== activity.id),
    });
    announce("", `Removed ${activity.name} from Day ${dayIndex + 1}.`, prevDays);
  };

  const warnings = manualDayWarnings(day, request);
  const totals = manualBudgetTotals(activeDays, draft.budget);
  const totalStops = activeDays.reduce((sum, d) => sum + d.activities.length, 0);

  const timedActivities = day.activities
    .filter(isTimed)
    .sort((a, b) => a.start.localeCompare(b.start));
  const flexibleActivities = day.activities.filter((a) => !isTimed(a));
  const pinnedCount = day.activities.filter(
    (a) => a.lat !== null && a.lng !== null,
  ).length;
  const dayPlannedCost =
    day.stay +
    day.food +
    day.transport +
    day.activities.reduce(
      (sum, a) => sum + (a.manual?.price === "unknown" ? 0 : a.cost),
      0,
    );

  let previewActivity: Activity | undefined;
  if (currentPlace && catalogIndex !== undefined) {
    try {
      previewActivity = catalogActivity(
        currentPlace.id,
        request,
        activeDays[catalogIndex],
      );
    } catch {
      /* choose a compatible day in the preview */
    }
  }

  const renderActivityCard = (a: Activity, i: number, list: Activity[]) => (
    <li
      key={a.id}
      id={`activity-${a.id}`}
      className={`manual-stop-card ${highlightId === a.id ? "is-highlighted" : ""} ${selectedMapPin === a.id ? "is-map-selected" : ""}`}
    >
      <div className="manual-stop-top">
        <div className="manual-stop-main">
          <div className="manual-stop-badges">
            <span className={`time-pill ${isTimed(a) ? "" : "flexible"}`}>
              {isTimed(a) ? `${a.start}–${endTime(a)}` : "Flexible"}
            </span>
            <span className="cost-pill">{activityCostLabel(a)}</span>
            {a.locked && (
              <span className="locked-label">
                <LockKeyhole size={12} /> Fixed
              </span>
            )}
          </div>
          <strong className="manual-stop-title">{a.name}</strong>
        </div>
        <div className="manual-item-actions">
          {a.lat !== null && showCatalog && (
            <button
              type="button"
              className="icon-button"
              aria-label={`Show ${a.name} on map`}
              title="Show on map"
              onClick={() => {
                setSelectedMapPin(a.id);
                setSideTab("map");
              }}
            >
              <MapPin size={14} />
            </button>
          )}
          <button
            type="button"
            className="icon-button"
            aria-label={`Edit ${a.name}`}
            title="Edit time & details"
            onClick={() => {
              setEditor(a);
              setSnapshotDay(dayIndex);
            }}
          >
            <Pencil size={14} />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={`${a.locked ? "Unlock" : "Lock"} ${a.name}`}
            title={
              a.locked ? "Unlock fixed commitment" : "Mark as fixed commitment"
            }
            onClick={() => toggleLock(a)}
          >
            {a.locked ? (
              <LockKeyhole size={14} />
            ) : (
              <LockKeyholeOpen size={14} />
            )}
          </button>
          {!isTimed(a) && list.length > 1 && (
            <>
              <button
                type="button"
                className="icon-button"
                disabled={i === 0}
                aria-label={`Move ${a.name} up`}
                onClick={() => reorderActivity(a.id, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                className="icon-button"
                disabled={i === list.length - 1}
                aria-label={`Move ${a.name} down`}
                onClick={() => reorderActivity(a.id, 1)}
              >
                ↓
              </button>
            </>
          )}
          {activeDays.length > 1 && (
            <select
              className="compact-move-select"
              aria-label={`Move ${a.name} to day`}
              value=""
              onChange={(e) => {
                if (e.target.value) move(a, Number(e.target.value));
              }}
            >
              <option value="">Move…</option>
              {activeDays.map(
                (d, j) =>
                  j !== dayIndex &&
                  canMoveTo(a, d) && (
                    <option key={d.id} value={j}>
                      Day {j + 1} · {destination(d.destination)?.name}
                    </option>
                  ),
              )}
            </select>
          )}
          <HoldButton
            className="icon-button"
            aria-label={`Remove ${a.name}`}
            title="Hold to remove"
            holdMs={700}
            onConfirm={() => removeActivity(a)}
          >
            <Trash2 size={14} />
          </HoldButton>
        </div>
      </div>
    </li>
  );

  return (
    <div className="manual-board">
      <div className="manual-top-bar">
        <div className="manual-cost-pill">
          <span>Planned subtotal:</span>
          <strong>{peso(totals.planned)}</strong>
          {draft.budget.limit !== null && (
            <span className="fine-print">
              / {peso(draft.budget.limit)} limit
            </span>
          )}
        </div>
        {onDraftTrip && (
          <ProgressButton
            type="button"
            className="button secondary small"
            busy={draftBusy}
            busyLabel="Drafting plan…"
            onClick={onDraftTrip}
          >
            <Sparkles size={14} />{" "}
            {totalStops > 0
              ? "Re-draft full trip with AI"
              : "Draft full trip with AI"}
          </ProgressButton>
        )}
      </div>

      <div className="day-tabs manual-day-tabs" role="tablist" aria-label="Itinerary days">
        {draft.days.map((d, i) => {
          const outside = i >= request.days;
          const dayWarnings = manualDayWarnings(d, request).length;
          return (
            <button
              type="button"
              role="tab"
              aria-selected={i === dayIndex}
              className={`${i === dayIndex ? "selected" : ""} ${outside ? "outside" : ""}`}
              key={d.id}
              onClick={() => {
                change(selectDay(i));
                setError("");
                setHighlightId("");
                setStatus("");
                setSelectedMapPin("");
              }}
            >
              <span>
                Day {i + 1}
                {dayWarnings > 0 && " ⚠"}
              </span>
              <small>
                {destination(d.destination)?.name} ·{" "}
                {outside
                  ? "Outside trip"
                  : d.transfer
                    ? "Travel"
                    : d.activities.length
                      ? `${d.activities.length} ${d.activities.length === 1 ? "stop" : "stops"}`
                      : "Open"}
              </small>
            </button>
          );
        })}
      </div>

      <div className={`manual-workspace ${showCatalog ? "" : "single-col"}`}>
        <div className="manual-day">
          <div className="manual-day-header">
            <div>
              <span className="eyebrow">
                {day.date} · {day.transfer ? "CONNECTION DAY" : destination(day.destination)?.name.toUpperCase()}
              </span>
              <h3>
                Day {dayIndex + 1} · {day.title}
              </h3>
              <p className="fine-print">
                {peso(dayPlannedCost)} estimated for Day {dayIndex + 1}
              </p>
            </div>
            {showCatalog && (
              <button
                type="button"
                className={`button small ${showAssist ? "" : "secondary"}`}
                aria-expanded={showAssist}
                onClick={() => setShowAssist((prev) => !prev)}
              >
                <Sparkles size={15} /> {showAssist ? "Hide AI Assist" : "AI Assist"}
              </button>
            )}
          </div>

          {status && (
            <div className="manual-status-bar" role="status" aria-live="polite">
              <span>{status}</span>
              <div className="trip-toolbar">
                {highlightId && (
                  <button
                    type="button"
                    className="text-link plain-button"
                    onClick={() => {
                      const target = day.activities.find(
                        (a) => a.id === highlightId,
                      );
                      if (target) {
                        setEditor(target);
                        setSnapshotDay(dayIndex);
                      }
                    }}
                  >
                    Edit time/details
                  </button>
                )}
                {undoSnapshot && (
                  <button
                    type="button"
                    className="text-link plain-button"
                    onClick={() => {
                      change({ ...draft, days: undoSnapshot });
                      setUndoSnapshot(null);
                      setHighlightId("");
                      setStatus("Undid last change.");
                    }}
                  >
                    <RotateCcw size={13} /> Undo
                  </button>
                )}
              </div>
            </div>
          )}

          {dayIndex >= request.days && (
            <p className="notice">
              This day is outside your trip dates. Move or remove its activities
              and time blocks, or increase your days in The basics.
            </p>
          )}

          {!!warnings.length && (
            <details className="manual-warnings-pill" role="status">
              <summary>
                {warnings.length}{" "}
                {warnings.length === 1 ? "schedule note" : "schedule notes"} to
                check
              </summary>
              <ul>
                {warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </details>
          )}

          {error && !currentPlace && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}

          {showAssist && showCatalog && (
            <DayAssistPanel
              request={request}
              draft={draft}
              change={change}
              dayId={day.id}
              onClose={() => setShowAssist(false)}
            />
          )}

          {day.transfer && (
            <div className="manual-empty-day">
              <p>
                This day is set aside for travel between destinations. Add your
                confirmed ferry, flight, or meal times below.
              </p>
            </div>
          )}

          {!day.transfer && !day.activities.length && (
            <div className="manual-empty-day">
              <p>
                <strong>Day {dayIndex + 1} is open.</strong> Pick places from the{" "}
                {baseName} directory, add your own note, or click{" "}
                <strong>AI Assist</strong> for curated ideas.
              </p>
            </div>
          )}

          {!!timedActivities.length && (
            <div className="manual-schedule-group">
              <h4 className="manual-group-label">Scheduled</h4>
              <ol className="manual-items">
                {timedActivities.map((a, i) =>
                  renderActivityCard(a, i, timedActivities),
                )}
              </ol>
            </div>
          )}

          {!!flexibleActivities.length && (
            <div className="manual-schedule-group">
              <h4 className="manual-group-label">Anytime today (flexible)</h4>
              <ol className="manual-items">
                {flexibleActivities.map((a, i) =>
                  renderActivityCard(a, i, flexibleActivities),
                )}
              </ol>
            </div>
          )}

          {!!day.windows?.length && (
            <div className="manual-schedule-group">
              <h4 className="manual-group-label">Free time blocks</h4>
              {day.windows.map((gap) => (
                <div className="manual-window" key={gap.id}>
                  <div>
                    <strong>
                      {gap.start}–{gap.end}
                    </strong>{" "}
                    ·{" "}
                    {gap.intent === "free"
                      ? "Protected free time"
                      : gap.intent === "open"
                        ? "Open to suggestions"
                        : "Unplanned"}
                  </div>
                  <div className="trip-toolbar">
                    <button
                      type="button"
                      className="text-link plain-button"
                      onClick={() => setWindow(gap)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="text-link plain-button"
                      onClick={() =>
                        updateDay({
                          ...day,
                          windows: day.windows?.filter((w) => w.id !== gap.id),
                        })
                      }
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {dayIndex < request.days && (
            <div className="manual-quick-add" aria-label="Quick add to day">
              <button
                type="button"
                className="button secondary small"
                disabled={day.activities.length >= 30}
                onClick={() => {
                  setSnapshotDay(dayIndex);
                  setEditor({
                    ...blankActivity("", "09:00", "Personal activity"),
                    description: "",
                    manual: {
                      ...manualDefaults,
                      base: day.transfer ? undefined : day.destination,
                    },
                  });
                }}
              >
                <Plus size={14} /> Custom activity
              </button>
              <button
                type="button"
                className="button secondary small"
                disabled={day.activities.length >= 30}
                onClick={() => {
                  setSnapshotDay(dayIndex);
                  setEditor({
                    ...blankActivity("", "12:00", "Food"),
                    description: "",
                    manual: {
                      ...manualDefaults,
                      base: day.transfer ? undefined : day.destination,
                    },
                  });
                }}
              >
                <Utensils size={14} /> Meal
              </button>
              <button
                type="button"
                className="button secondary small"
                disabled={day.activities.length >= 30}
                onClick={() => {
                  setSnapshotDay(dayIndex);
                  setEditor({
                    ...blankActivity("", "18:00", "Reservation"),
                    description: "",
                    locked: true,
                    manual: {
                      ...manualDefaults,
                      base: day.transfer ? undefined : day.destination,
                    },
                  });
                }}
              >
                <CalendarClock size={14} /> Booking
              </button>
              <button
                type="button"
                className="button secondary small"
                disabled={(day.windows?.length ?? 0) >= 20}
                onClick={() =>
                  setWindow({
                    id: uid(),
                    start: "13:00",
                    end: "15:00",
                    intent: "free",
                  })
                }
              >
                <Coffee size={14} /> Free time
              </button>
            </div>
          )}
        </div>

        {showCatalog && (
          <aside className="manual-side-col" aria-label="Places and map for this day">
            <div className="manual-side-tabs" role="tablist" aria-label="Day tools">
              <button
                type="button"
                role="tab"
                aria-selected={sideTab === "places"}
                className={sideTab === "places" ? "selected" : ""}
                onClick={() => setSideTab("places")}
              >
                Browse places ({found.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sideTab === "map"}
                className={sideTab === "map" ? "selected" : ""}
                onClick={() => setSideTab("map")}
              >
                <MapPin size={14} /> Day map ({pinnedCount})
              </button>
            </div>

            {sideTab === "places" ? (
              <section className="manual-catalog" aria-label="Places for this day">
                <h3>Places in {baseName}</h3>
                <div className="form-grid">
                  <label>
                    Search places
                    <input
                      type="search"
                      placeholder={`Search ${baseName}…`}
                      value={draft.search}
                      onChange={(e) =>
                        change({ ...draft, search: e.target.value, page: 1 })
                      }
                    />
                  </label>
                  <label>
                    Category
                    <select
                      value={draft.category}
                      onChange={(e) =>
                        change({ ...draft, category: e.target.value, page: 1 })
                      }
                    >
                      <option value="all">All categories</option>
                      {directoryCategories.map((category) => (
                        <option key={category}>{category}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <p role="status" className="fine-print">
                  {found.length
                    ? `${found.length} ${found.length === 1 ? "place" : "places"}`
                    : `No places found in ${baseName}.`}
                </p>
                {!found.length && (draft.search || draft.category !== "all") && (
                  <button
                    type="button"
                    className="text-link plain-button"
                    onClick={() =>
                      change({ ...draft, search: "", category: "all", page: 1 })
                    }
                  >
                    Clear filters
                  </button>
                )}
                <div className="manual-catalog-results">
                  {found.slice((page - 1) * 6, page * 6).map((p) => {
                    const place = discoveryPlace(p.id)!;
                    const added = alreadyInTrip(place);
                    return (
                      <CatalogPreview
                        key={p.id}
                        place={place}
                        request={request}
                        compact
                      >
                        <button
                          type="button"
                          className="button small"
                          disabled={added || day.activities.length >= 30}
                          onClick={() => quickAddPlace(place)}
                        >
                          {added ? (
                            "Already in trip"
                          ) : (
                            <>
                              <Plus size={14} /> Add to Day {dayIndex + 1}
                            </>
                          )}
                        </button>
                      </CatalogPreview>
                    );
                  })}
                </div>
                {found.length > 6 && (
                  <div className="trip-toolbar">
                    <button
                      type="button"
                      className="text-link plain-button"
                      disabled={page <= 1}
                      onClick={() => change({ ...draft, page: page - 1 })}
                    >
                      Previous places
                    </button>
                    <span className="fine-print">
                      Page {page} of {Math.max(1, Math.ceil(found.length / 6))}
                    </span>
                    <button
                      type="button"
                      className="text-link plain-button"
                      disabled={page * 6 >= found.length}
                      onClick={() => change({ ...draft, page: page + 1 })}
                    >
                      Next places
                    </button>
                  </div>
                )}
              </section>
            ) : (
              <div className="manual-map-panel">
                <Suspense
                  fallback={
                    <div className="map-loading">Unfolding your map…</div>
                  }
                >
                  <TripMap
                    key={day.id}
                    activities={day.activities}
                    slug={day.destination}
                    selected={selectedMapPin}
                    onSelect={(id) => setSelectedMapPin(id)}
                  />
                </Suspense>
                <p className="fine-print">
                  Approximate stop locations for Day {dayIndex + 1}. No verified
                  road or marine route is drawn.
                </p>
              </div>
            )}
          </aside>
        )}
      </div>

      {currentPlace && !editor && (
        <ConfirmDialog
          title={`Add ${currentPlace.name}?`}
          action={`Add to Day ${catalogIndex !== undefined ? catalogIndex + 1 : ""}`}
          confirmDisabled={!previewActivity}
          onClose={closePreview}
          onConfirm={() => {
            if (!previewActivity || catalogIndex === undefined) return;
            if (alreadyInTrip(currentPlace)) {
              setError("This place is already on your itinerary.");
              return;
            }
            const targetDay = draft.days[catalogIndex];
            const activity = quickCatalogActivity(
              currentPlace.id,
              request,
              targetDay,
            );
            const prevDays = draft.days;
            change({
              ...selectDay(catalogIndex),
              days: draft.days.map((row, i) =>
                i === catalogIndex
                  ? { ...row, activities: [...row.activities, activity] }
                  : row,
              ),
            });
            announce(
              activity.id,
              `Added ${currentPlace.name} to Day ${catalogIndex + 1}.`,
              prevDays,
            );
            closePreview();
          }}
        >
          <CatalogPreview place={currentPlace} request={request} />
          {catalogIndex !== undefined ? (
            <label>
              Day for this visit
              <select
                value={catalogIndex}
                onChange={(e) => {
                  setPreviewDay(Number(e.target.value));
                  setError("");
                }}
              >
                {visitDays.map((index) => (
                  <option key={activeDays[index].id} value={index}>
                    Day {index + 1} ·{" "}
                    {destination(activeDays[index].destination)?.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <p>
                {currentPlace.baseSlug
                  ? `There’s no available day in ${destination(currentPlace.baseSlug)?.name} for this visit.`
                  : "Lakbay hasn’t assigned this place to a trip destination. If you’ve planned the visit, you can add it as your own activity."}
              </p>
              {currentPlace.baseSlug && editBasics && (
                <button
                  type="button"
                  className="text-link plain-button"
                  onClick={() => {
                    closePreview();
                    editBasics();
                  }}
                >
                  Edit trip destinations
                </button>
              )}
            </>
          )}
          {error && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}
        </ConfirmDialog>
      )}

      {editor && (
        <ActivityForm
          key={editor.id}
          initial={editor}
          onClose={() => setEditor(null)}
          onSave={(activity) => {
            const d = draft.days[snapshotDay];
            if (!d) throw new Error("Choose a day again.");
            const original = d.activities.find((a) => a.id === activity.id);
            const exists = !!original;
            if (!exists && d.activities.length >= 30)
              throw new Error(
                "This day is full. Move a stop or choose another day.",
              );
            if (
              !exists &&
              isTimed(activity) &&
              d.windows?.some(
                (w) =>
                  w.intent === "free" &&
                  activity.start < w.end &&
                  endTime(activity) > w.start,
              )
            )
              throw new Error(
                "That time is marked as protected free time. Choose another time or edit the block.",
              );
            const updated = {
              ...activity,
              manual: {
                ...activity.manual!,
                reviewedDate:
                  (original?.locked && original.manual?.reviewedDate) || d.date,
              },
            };
            const prevDays = draft.days;
            change({
              ...selectDay(snapshotDay),
              days: draft.days.map((row, i) =>
                i === snapshotDay
                  ? {
                      ...d,
                      activities: exists
                        ? d.activities.map((a) =>
                            a.id === activity.id ? updated : a,
                          )
                        : [...d.activities, updated],
                    }
                  : row,
              ),
            });
            announce(
              activity.id,
              exists
                ? `Updated Day ${snapshotDay + 1}.`
                : `Added to Day ${snapshotDay + 1}.`,
              prevDays,
            );
            setEditor(null);
          }}
        />
      )}

      {window && (
        <WindowForm
          initial={window}
          cancel={() => setWindow(null)}
          save={(value) => {
            if (
              (day.windows?.length ?? 0) >= 20 &&
              !day.windows?.some((w) => w.id === value.id)
            )
              throw new Error(
                "This day already has 20 free-time blocks. Edit or remove an existing one first.",
              );
            if (
              day.windows?.some(
                (w) =>
                  w.id !== value.id &&
                  w.start < value.end &&
                  w.end > value.start,
              )
            )
              throw new Error(
                "Choose a time block that does not overlap another saved block.",
              );
            updateDay({
              ...day,
              windows: [
                ...(day.windows ?? []).filter((w) => w.id !== value.id),
                value,
              ],
            });
            setWindow(null);
          }}
        />
      )}
    </div>
  );
}
