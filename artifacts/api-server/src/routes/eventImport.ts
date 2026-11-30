import type { LookupAddress } from "node:dns";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { request as httpsRequest } from "node:https";
import { Router, type IRouter, type Request, type Response } from "express";
import { logger } from "../lib/logger";

const router: IRouter = Router();
const MAX_HTML_LENGTH = 2_000_000;
const MAX_REDIRECTS = 3;

type JsonRecord = Record<string, unknown>;

export class EventImportError extends Error {}

class BookMyShowAccessBlockedError extends EventImportError {}

function importError(message: string): EventImportError {
  return new EventImportError(message);
}

export type ImportedEventDetails = {
  title?: string;
  description?: string;
  venueName?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  category?: string;
  tags?: string[];
  startTime?: string;
  endTime?: string;
  officialUrl: string;
  ticketUrl: string;
  warnings: string[];
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) {
    const octets = address.split(".").map(Number);
    const [first, second, third] = octets;
    if (first === undefined || second === undefined || third === undefined) {
      return false;
    }

    return !(
      first === 0 ||
      first === 10 ||
      first === 127 ||
      first >= 224 ||
      (first === 100 && second !== undefined && second >= 64 && second <= 127) ||
      (first === 169 && second === 254) ||
      (first === 172 && second !== undefined && second >= 16 && second <= 31) ||
      (first === 192 && second === 168) ||
      (first === 192 && second === 0 && third === 0) ||
      (first === 192 && second === 0 && third === 2) ||
      (first === 198 && second === 18) ||
      (first === 198 && second === 19) ||
      (first === 198 && second === 51 && third === 100) ||
      (first === 203 && second === 0 && third === 113)
    );
  }

  if (version === 6) {
    const firstGroup = Number.parseInt(address.split(":")[0] ?? "", 16);
    return (
      firstGroup >= 0x2000 &&
      firstGroup <= 0x3fff &&
      !address.toLowerCase().startsWith("2001:db8:") &&
      !address.toLowerCase().startsWith("2001:0000:") &&
      !address.toLowerCase().startsWith("2002:")
    );
  }

  return false;
}

async function resolvePublicAddresses(hostname: string): Promise<LookupAddress[]> {
  const normalizedHost = hostname.toLowerCase().replace(/\.$/, "");
  if (
    !normalizedHost ||
    normalizedHost === "localhost" ||
    normalizedHost.endsWith(".localhost") ||
    normalizedHost.endsWith(".local") ||
    normalizedHost.endsWith(".internal")
  ) {
    throw importError("For safety, local or private network links cannot be imported.");
  }

  const addresses =
    isIP(normalizedHost) !== 0
      ? [{ address: normalizedHost, family: isIP(normalizedHost) }]
      : await lookup(normalizedHost, { all: true, verbatim: true });

  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw importError("For safety, local or private network links cannot be imported.");
  }
  return addresses;
}

function isSupportedUrl(value: URL): boolean {
  return (
    value.protocol === "https:" &&
    value.port === "" &&
    !value.username &&
    !value.password
  );
}

function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&nbsp;/gi, " ")
    .replace(/&ndash;/gi, "–")
    .replace(/&mdash;/gi, "—")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCodePoint(Number(code)),
    )
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      String.fromCodePoint(parseInt(code, 16)),
    );
}

function asLocalDateTime(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    const timestamp = value < 100_000_000_000 ? value * 1_000 : value;
    const date = new Date(timestamp);
    return Number.isNaN(date.getTime())
      ? undefined
      : date.toISOString().slice(0, 19);
  }
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmedValue = value.trim();
  const match = trimmedValue.match(
    /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?$/,
  );
  if (match) {
    return `${match[1]}T${match[2]}:${match[3] ?? "00"}`;
  }

  const dateOnly = trimmedValue.match(/^(\d{4}-\d{2}-\d{2})$/);
  if (dateOnly?.[1]) {
    return `${dateOnly[1]}T00:00:00`;
  }

  if (!/\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i.test(trimmedValue)) {
    return undefined;
  }
  const parsed = new Date(trimmedValue);
  return Number.isNaN(parsed.getTime())
    ? undefined
    : parsed.toISOString().slice(0, 19);
}

function combineDateAndClock(dateValue: unknown, clockValue: unknown): string | undefined {
  if (typeof dateValue !== "string" || typeof clockValue !== "string") {
    return undefined;
  }
  const date = dateValue.trim().match(/^(\d{4}-\d{2}-\d{2})$/)?.[1];
  const clock = clockValue.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!date || !clock) {
    return undefined;
  }

  let hour = Number(clock[1]);
  const minute = Number(clock[2] ?? 0);
  const meridiem = clock[3]?.toUpperCase();
  if (meridiem) {
    if (hour < 1 || hour > 12) return undefined;
    hour = (hour % 12) + (meridiem === "PM" ? 12 : 0);
  }
  if (hour > 23 || minute > 59) {
    return undefined;
  }
  return `${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00`;
}

function addIsoDuration(value: string, duration: unknown): string | undefined {
  if (typeof duration !== "string") {
    return undefined;
  }

  const match = duration.match(
    /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/,
  );
  if (!match) {
    return undefined;
  }

  const base = Date.parse(`${value}Z`);
  if (!Number.isFinite(base)) {
    return undefined;
  }

  const durationMs =
    Number(match[1] ?? 0) * 86_400_000 +
    Number(match[2] ?? 0) * 3_600_000 +
    Number(match[3] ?? 0) * 60_000 +
    Number(match[4] ?? 0) * 1_000;
  const end = new Date(base + durationMs);
  return `${end.toISOString().slice(0, 19)}`;
}

function findEventObjects(value: unknown, found: JsonRecord[] = []): JsonRecord[] {
  const pending: unknown[] = [value];
  let visited = 0;
  while (pending.length > 0 && visited < 20_000) {
    const current = pending.pop();
    visited += 1;
    if (Array.isArray(current)) {
      for (const child of current) {
        if (pending.length >= 20_000) break;
        pending.push(child);
      }
      continue;
    }
    if (!isRecord(current)) {
      continue;
    }

    const typeValue = current["@type"];
    const types = Array.isArray(typeValue) ? typeValue : [typeValue];
    if (
      types.some(
        (type) => typeof type === "string" && /event/i.test(type),
      ) &&
      (typeof current.startDate === "string" || typeof current.endDate === "string")
    ) {
      found.push(current);
    }

    for (const child of Object.values(current)) {
      if (pending.length >= 20_000) break;
      pending.push(child);
    }
  }
  return found;
}

function findEmbeddedEventObjects(
  value: unknown,
  sourceUrl: URL,
): Array<{ event: JsonRecord; score: number }> {
  const wantedId = sourceUrl.pathname.split("/").filter(Boolean).at(-1)?.toLowerCase();
  const pending: unknown[] = [value];
  const found: Array<{ event: JsonRecord; score: number }> = [];
  let visited = 0;

  while (pending.length > 0 && visited < 20_000) {
    const current = pending.pop();
    visited += 1;
    if (Array.isArray(current)) {
      for (const child of current) {
        if (pending.length >= 20_000) break;
        pending.push(child);
      }
      continue;
    }
    if (!isRecord(current)) {
      continue;
    }

    const fields = Object.entries(current);
    const getString = (keys: string[]) => {
      const field = fields.find(
        ([key, fieldValue]) =>
          keys.includes(key.toLowerCase()) && typeof fieldValue === "string",
      );
      return typeof field?.[1] === "string" ? field[1] : undefined;
    };
    const title = getString(["name", "title", "eventname", "displayname"]);
    const start = fields.find(
      ([key, fieldValue]) =>
        ["startdate", "starttime", "eventdate", "eventstartdate", "showdate"].includes(key.toLowerCase()) &&
        asLocalDateTime(fieldValue) !== undefined,
    );
    const eventType = current["@type"];
    const isTypedEvent =
      typeof eventType === "string"
        ? /event/i.test(eventType)
        : Array.isArray(eventType) &&
          eventType.some((type) => typeof type === "string" && /event/i.test(type));
    const hasLocation = fields.some(([key]) =>
      ["location", "venue", "venuename", "place"].includes(key.toLowerCase()),
    );
    const idMatches = Boolean(
      wantedId &&
        fields.some(
          ([key, fieldValue]) =>
            ["id", "eventid", "eventcode", "code", "slug"].includes(key.toLowerCase()) &&
            typeof fieldValue === "string" &&
            fieldValue.toLowerCase() === wantedId,
        ),
    );

    if (title && start && (isTypedEvent || hasLocation || idMatches)) {
      found.push({
        event: current,
        score: (idMatches ? 4 : 0) + (isTypedEvent ? 2 : 0) + (hasLocation ? 1 : 0),
      });
    }
    for (const child of Object.values(current)) {
      if (pending.length >= 20_000) break;
      pending.push(child);
    }
  }

  return found.sort((first, second) => second.score - first.score);
}

function readEmbeddedJson(html: string): unknown[] {
  const scripts = html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) ?? [];
  const values: unknown[] = [];

  for (const script of scripts) {
    const attributes = script.match(/^<script\b([^>]*)>/i)?.[1] ?? "";
    const type = attributes.match(/\btype\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    const id = attributes.match(/\bid\s*=\s*["']([^"']+)["']/i)?.[1] ?? "";
    const isJson =
      type === "application/ld+json" ||
      type === "application/json" ||
      /__NEXT_DATA__|__NUXT_DATA__|initial[-_]?state|initial[-_]?data|apollo/i.test(id);
    if (!isJson) {
      continue;
    }

    const body = script.match(/>([\s\S]*?)<\/script>/i)?.[1]?.trim();
    if (!body) {
      continue;
    }
    try {
      values.push(JSON.parse(body));
    } catch {
      // Some providers emit incomplete hydration JSON; continue with other page metadata.
    }
  }

  return values;
}

function readMetaContent(html: string, key: string): string | undefined {
  const metaTags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of metaTags) {
    const keyMatch = tag.match(
      /\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i,
    );
    if (keyMatch?.[1]?.toLowerCase() !== key.toLowerCase()) {
      continue;
    }
    const content = tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i);
    if (content?.[1]) {
      return decodeHtml(content[1]);
    }
  }
  return undefined;
}

function readEmbeddedValue(html: string, keys: string[]): string | undefined {
  for (const key of keys) {
    const match = html.match(
      new RegExp(`["']${key}["']\\s*:\\s*["']([^"']+)["']`, "i"),
    );
    if (match?.[1]) {
      return decodeHtml(match[1]);
    }
  }
  return undefined;
}

function extractVisibleSchedule(html: string): {
  startTime?: string;
  endTime?: string;
} {
  const text = decodeHtml(
    html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\b([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})\b/g, "$2 $1 $3")
    .replace(/\s+/g, " ");
  const datePattern =
    "(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)(?:day)?[,]?\\s*)?(\\d{1,2})\\s+([A-Za-z]{3,9})[,]?\\s+(\\d{4})";
  const dateRange = text.match(
    new RegExp(`${datePattern}\\s*(?:-|–|to)\\s*${datePattern}`, "i"),
  );
  const dateMatch =
    dateRange ??
    text.match(new RegExp(datePattern, "i"));
  const timeMatches = [
    ...text.matchAll(/\b(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\b/gi),
  ];
  const timeMatch = timeMatches[0];
  if (!dateMatch || !timeMatch) {
    return {};
  }

  const monthNumbers: Record<string, number> = {
    jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
    apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6,
    aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9,
    october: 9, nov: 10, november: 10, dec: 11, december: 11,
  };
  const toDate = (day: string, month: string, year: string, hour: number, minute: number) => {
    const monthNumber = monthNumbers[month.toLowerCase()];
    if (
      monthNumber === undefined ||
      Number(day) < 1 ||
      hour < 0 ||
      hour > 23 ||
      minute < 0 ||
      minute > 59
    ) {
      return undefined;
    }
    const date = new Date(Date.UTC(Number(year), monthNumber, Number(day), hour, minute));
    if (date.getUTCDate() !== Number(day) || date.getUTCMonth() !== monthNumber) {
      return undefined;
    }
    return date.toISOString().slice(0, 19);
  };

  const parseTime = (
    hourValue: string | undefined,
    minuteValue: string | undefined,
    meridiem: string | undefined,
  ) => {
    const hour12 = Number(hourValue);
    const minute = Number(minuteValue ?? 0);
    if (hour12 < 1 || hour12 > 12 || minute > 59) {
      return undefined;
    }
    return {
      hour: (hour12 % 12) + (meridiem?.toUpperCase() === "PM" ? 12 : 0),
      minute,
    };
  };
  const firstTime = parseTime(timeMatch[1], timeMatch[2], timeMatch[3]);
  if (!firstTime) {
    return {};
  }
  const startTime = toDate(
    dateMatch[1],
    dateMatch[2],
    dateMatch[3],
    firstTime.hour,
    firstTime.minute,
  );
  if (!startTime) {
    return {};
  }

  let endDateTime: string | undefined;
  if (dateRange) {
    endDateTime = toDate(
      dateRange[4],
      dateRange[5],
      dateRange[6],
      firstTime.hour,
      firstTime.minute,
    );
  }

  const timeRangeMatch = text.match(
    /\b(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*(?:-|–|to)\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\b/i,
  );
  if (timeRangeMatch) {
    const endClock = parseTime(
      timeRangeMatch[4],
      timeRangeMatch[5],
      timeRangeMatch[6],
    );
    if (endClock) {
      const endDate = dateRange
        ? toDate(dateRange[4], dateRange[5], dateRange[6], endClock.hour, endClock.minute)
        : toDate(dateMatch[1], dateMatch[2], dateMatch[3], endClock.hour, endClock.minute);
      if (endDate) {
        const startMillis = Date.parse(`${startTime}Z`);
        const endMillis = Date.parse(`${endDate}Z`);
        const adjustedEnd = endMillis < startMillis
          ? new Date(endMillis + 86_400_000).toISOString().slice(0, 19)
          : endDate;
        return { startTime, endTime: adjustedEnd };
      }
    }
  }

  const durationMatch = text.match(
    /\b(?:(\d+)\s*hours?(?:\s*(\d+)\s*minutes?)?|(\d+)\s*minutes?)\b/i,
  );
  const durationMinutes = Number(durationMatch?.[1] ?? 0) * 60 +
    Number(durationMatch?.[2] ?? durationMatch?.[3] ?? 0);
  const durationEnd = (value: string) => {
    const milliseconds = Date.parse(`${value}Z`);
    return durationMinutes > 0
      ? new Date(milliseconds + durationMinutes * 60_000).toISOString().slice(0, 19)
      : value;
  };

  return {
    startTime,
    endTime: endDateTime ? durationEnd(endDateTime) : durationEnd(startTime),
  };
}

function getAddress(location: unknown): {
  venueName?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
} {
  if (!isRecord(location)) {
    return {};
  }

  const venueName = typeof location.name === "string" ? location.name : undefined;
  const geo = isRecord(location.geo) ? location.geo : undefined;
  const latitude = typeof geo?.latitude === "number" ? geo.latitude : undefined;
  const longitude = typeof geo?.longitude === "number" ? geo.longitude : undefined;
  const hasValidCoordinates =
    latitude !== undefined &&
    longitude !== undefined &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180;
  const addressValue = location.address;
  if (typeof addressValue === "string") {
    return {
      venueName,
      address: addressValue,
      ...(hasValidCoordinates ? { latitude, longitude } : {}),
    };
  }
  if (!isRecord(addressValue)) {
    return {
      venueName,
      ...(hasValidCoordinates ? { latitude, longitude } : {}),
    };
  }

  const address = [
    addressValue.streetAddress,
    addressValue.addressLocality,
    addressValue.addressRegion,
    addressValue.postalCode,
    addressValue.addressCountry,
  ]
    .filter((part): part is string => typeof part === "string" && part.length > 0)
    .join(", ");
  return {
    venueName,
    address: address || undefined,
    ...(hasValidCoordinates ? { latitude, longitude } : {}),
  };
}

function inferEventCategory(text: string): { category?: string; tags: string[] } {
  const normalized = text.toLowerCase();
  const classifications: Array<{ pattern: RegExp; category: string; tag: string }> = [
    { pattern: /\b(cricket|football|soccer|tennis|badminton|hockey|basketball|kabaddi|sports?|match|tournament|league|ipl)\b/, category: "SPORTS", tag: "SPORTS" },
    { pattern: /\b(movie|film|cinema|screening)\b/, category: "MOVIES", tag: "MOVIES" },
    { pattern: /\b(stand.?up|comedian|comedy)\b/, category: "COMEDY", tag: "COMEDY" },
    { pattern: /\b(theatre|theater|play|drama|musical)\b/, category: "THEATRE", tag: "THEATRE" },
    { pattern: /\b(arts?|crafts?|painting|sculpture|exhibition)\b/, category: "ARTS_AND_CRAFTS", tag: "ARTS_AND_CRAFTS" },
    { pattern: /\b(concert|music|dj|gig|singer|band|festival)\b/, category: "MUSIC", tag: "LIVE_MUSIC" },
    { pattern: /\b(food|dining|tasting|culinary|restaurant)\b/, category: "FOOD", tag: "FOOD" },
    { pattern: /\b(photography|photo walk|photowalk)\b/, category: "PHOTOGRAPHY", tag: "PHOTOGRAPHY" },
    { pattern: /\b(technology|tech|startup|coding|developer|conference|summit)\b/, category: "TECHNOLOGY", tag: "TECHNOLOGY" },
  ];

  const match = classifications.find(({ pattern }) => pattern.test(normalized));
  return match
    ? { category: match.category, tags: [match.tag] }
    : { tags: [] };
}

function extractEventDetails(html: string, sourceUrl: URL): ImportedEventDetails {
  const embeddedData = readEmbeddedJson(html);
  const events = embeddedData.flatMap((data) => findEventObjects(data));
  const embeddedEvent = embeddedData
    .flatMap((data) => findEmbeddedEventObjects(data, sourceUrl))[0]?.event;
  const event = events[0] ?? embeddedEvent;
  const rawStartDate =
    event?.startDate ??
      event?.eventStartDate ??
      event?.eventDate ??
      event?.showDate ??
      event?.startTime ??
      readMetaContent(html, "event:start_time") ??
      readMetaContent(html, "startDate") ??
      readEmbeddedValue(html, ["startDate", "start_date", "startTime", "eventDate", "eventStartDate", "showDate"]);
  const startTime = asLocalDateTime(rawStartDate);
  const startClock =
    event?.eventStartTime ??
    event?.startTime ??
    event?.eventTime ??
    event?.time;
  const combinedStartTime = combineDateAndClock(rawStartDate, startClock);
  const rawEndDate =
    event?.endDate ??
    event?.eventEndDate ??
    event?.endTime ??
    readMetaContent(html, "event:end_time") ??
    readMetaContent(html, "endDate") ??
    readEmbeddedValue(html, ["endDate", "end_date", "endTime", "eventEndDate"]);
  const combinedEndTime = combineDateAndClock(
    rawEndDate,
    event?.eventEndTime ?? event?.endTime,
  );
  const duration =
    event?.duration ?? readEmbeddedValue(html, ["duration", "eventDuration"]);
  const visibleSchedule = extractVisibleSchedule(html);
  const resolvedStartTime =
    typeof rawStartDate === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(rawStartDate) &&
    visibleSchedule.startTime
      ? `${rawStartDate}T${visibleSchedule.startTime.slice(11)}`
      : combinedStartTime ?? startTime ?? visibleSchedule.startTime;
  let endTime = combinedEndTime ?? asLocalDateTime(rawEndDate);

  if (endTime === undefined && resolvedStartTime && duration) {
    endTime = addIsoDuration(resolvedStartTime, duration);
  } else if (
    endTime &&
    rawEndDate === endTime.slice(0, 10) &&
    resolvedStartTime
  ) {
    const startClock = resolvedStartTime.slice(11);
    endTime = `${endTime.slice(0, 10)}T${startClock}`;
    if (duration) {
      endTime = addIsoDuration(endTime, duration) ?? endTime;
    }
  }
  endTime ??= visibleSchedule.endTime;

  const structuredLocation = getAddress(event?.location ?? event?.venue ?? event?.place);
  const embeddedVenue =
    typeof event?.venueName === "string"
      ? event.venueName
      : typeof event?.location === "string"
        ? event.location
        : undefined;
  const venueName =
    structuredLocation.venueName ??
    embeddedVenue ??
    readMetaContent(html, "og:locality") ??
    readMetaContent(html, "event:venue");
  const address =
    structuredLocation.address ??
    ([
      readMetaContent(html, "og:street-address"),
      readMetaContent(html, "og:locality"),
      readMetaContent(html, "og:region"),
      readMetaContent(html, "og:country-name"),
    ]
      .filter((part): part is string => Boolean(part))
      .join(", ") || undefined);
  const title =
    (typeof event?.name === "string" && event.name) ||
    (typeof event?.title === "string" && event.title) ||
    (typeof event?.eventName === "string" && event.eventName) ||
    readMetaContent(html, "og:title") ||
    readMetaContent(html, "title") ||
    decodeHtml(
      sourceUrl.pathname
        .split("/")
        .filter((segment) => segment && !/^[a-z]{0,4}\d{5,}$/i.test(segment))
        .at(-1)
        ?.replace(/-[a-f0-9]{12,}(?:-[^-]+)*$/i, "")
        ?.replace(/-(?:buy|book)-tickets?$/i, "")
        ?.replace(/[-_]+/g, " ") ?? "",
    )
      .replace(/\b\w/g, (letter) => letter.toUpperCase())
      .trim() ||
    undefined;
  const description =
    (typeof event?.description === "string" && event.description) ||
    (typeof event?.summary === "string" && event.summary) ||
    (typeof event?.about === "string" && event.about) ||
    readMetaContent(html, "og:description") ||
    undefined;
  const providerCategory =
    typeof event?.category === "string"
      ? event.category
      : typeof event?.genre === "string"
        ? event.genre
        : "";
  const classification = inferEventCategory(
    `${title ?? ""} ${description ?? ""} ${providerCategory} ${sourceUrl.pathname}`,
  );
  const warnings: string[] = [];

  if (!resolvedStartTime) {
    warnings.push("The event start time could not be read from this page.");
  }
  if (!endTime) {
    warnings.push("The event end time could not be read from this page.");
  }

  return {
    ...(title ? { title: decodeHtml(title).trim() } : {}),
    ...(description ? { description: decodeHtml(description).trim() } : {}),
    ...(classification.category ? { category: classification.category } : {}),
    ...(classification.tags.length ? { tags: classification.tags } : {}),
    ...(venueName ? { venueName } : {}),
    ...(address ? { address } : {}),
    ...(structuredLocation.latitude !== undefined && structuredLocation.longitude !== undefined
      ? {
          latitude: structuredLocation.latitude,
          longitude: structuredLocation.longitude,
        }
      : {}),
    ...(resolvedStartTime ? { startTime: resolvedStartTime } : {}),
    ...(endTime ? { endTime } : {}),
    officialUrl: sourceUrl.toString(),
    ticketUrl: sourceUrl.toString(),
    warnings,
  };
}

function requestEventPage(
  url: URL,
  addresses: LookupAddress[],
): Promise<{ statusCode: number; headers: Record<string, string | string[] | undefined>; html: string }> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finishWithError = (error: Error) => {
      if (!settled) {
        settled = true;
        reject(error);
      }
    };

    const req = httpsRequest(
      {
        protocol: "https:",
        hostname: url.hostname,
        port: 443,
        path: `${url.pathname}${url.search}`,
        method: "GET",
        headers: {
          Accept: "text/html,application/xhtml+xml",
          "Accept-Encoding": "identity",
          "User-Agent": "AmigoEventImporter/1.0 (+https://amigo.app)",
        },
        lookup: (_hostname, options, callback) => {
          if (options && typeof options === "object" && options.all) {
            callback(null, addresses);
          } else {
            const first = addresses[0];
            if (!first) {
              callback(new Error("No public address found for event website."), "", 4);
            } else {
              callback(null, first.address, first.family);
            }
          }
        },
      },
      (response) => {
        const statusCode = response.statusCode ?? 502;
        const headers = response.headers;
        const chunks: Buffer[] = [];
        let totalBytes = 0;

        response.on("data", (chunk: Buffer | string) => {
          const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          totalBytes += bytes.byteLength;
          if (totalBytes > MAX_HTML_LENGTH) {
            response.destroy(new Error("The event page exceeded the import size limit."));
            return;
          }
          chunks.push(bytes);
        });
        response.on("end", () => {
          if (!settled) {
            settled = true;
            resolve({
              statusCode,
              headers,
              html: Buffer.concat(chunks).toString("utf8"),
            });
          }
        });
        response.on("error", (error) => finishWithError(error));
      },
    );

    req.setTimeout(8_000, () => {
      req.destroy(new Error("The event website took too long to respond."));
    });
    req.on("error", (error) => finishWithError(error));
    req.end();
  });
}

async function fetchEventPage(sourceUrl: URL): Promise<string> {
  let currentUrl = sourceUrl;

  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    if (!isSupportedUrl(currentUrl)) {
      throw importError("This event link redirects to an unsupported website. Try copying the direct event-page link.");
    }

    let addresses: LookupAddress[];
    try {
      addresses = await resolvePublicAddresses(currentUrl.hostname);
    } catch (error) {
      if (error instanceof EventImportError) {
        throw error;
      }
      throw importError("We couldn't reach this website. Check the link or enter the event details manually.");
    }

    let response: Awaited<ReturnType<typeof requestEventPage>>;
    try {
      response = await requestEventPage(currentUrl, addresses);
    } catch (error) {
      if (error instanceof Error && error.message.includes("size limit")) {
        throw importError("This event page is too large to import. You can still enter its details manually.");
      }
      if (error instanceof Error && error.message.includes("too long")) {
        throw importError("This website is taking too long to respond. Please try again or enter the details manually.");
      }
      throw importError("We couldn't read this event page. The website may be temporarily unavailable.");
    }

    if (response.statusCode >= 300 && response.statusCode < 400) {
      const location = response.headers.location;
      if (!location || redirects === MAX_REDIRECTS) {
        throw importError("This event link redirected too many times. Try opening the latest event link.");
      }
      currentUrl = new URL(Array.isArray(location) ? location[0] : location, currentUrl);
      continue;
    }

    if (response.statusCode === 403 || response.statusCode === 429) {
      if (/(?:^|\.)bookmyshow\.com$/i.test(currentUrl.hostname)) {
        throw new BookMyShowAccessBlockedError(
          "BookMyShow is blocking automatic access to this event page right now.",
        );
      }
      throw importError("This event website is blocking automatic access right now. Keep the link and enter any missing event details manually.");
    }
    if (response.statusCode === 404) {
      throw importError("We couldn't find that event page. Check that the link is correct and still active.");
    }
    if (response.statusCode >= 500) {
      throw importError("The event website is temporarily unavailable. Please try again in a little while.");
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw importError("We couldn't open that event page. Check the link or enter the details manually.");
    }

    const contentType = response.headers["content-type"] ?? "";
    const contentTypeValue = Array.isArray(contentType) ? contentType.join(" ") : contentType;
    if (!contentTypeValue.includes("text/html") && !contentTypeValue.includes("application/xhtml+xml")) {
      throw importError("That link doesn't point to a readable event page. Paste the event's webpage link instead.");
    }
    return response.html;
  }

  throw importError("We couldn't follow that event link. Try the direct event page URL.");
}

export async function importEventPage(rawUrl: unknown): Promise<ImportedEventDetails> {
  if (typeof rawUrl !== "string" || rawUrl.trim().length === 0) {
    throw importError("Paste the public webpage link for the event you want to add.");
  }

  let sourceUrl: URL;
  try {
    sourceUrl = new URL(rawUrl.trim());
  } catch {
    throw importError("That doesn't look like a valid link. Paste the full event-page URL and try again.");
  }

  if (!isSupportedUrl(sourceUrl)) {
    throw importError("Please use a public HTTPS event-page link. Local, private-network, and non-web links aren't supported.");
  }

  let html: string;
  try {
    html = await fetchEventPage(sourceUrl);
  } catch (error) {
    if (!(error instanceof BookMyShowAccessBlockedError)) {
      throw error;
    }

    const partial = extractEventDetails("", sourceUrl);
    return {
      ...partial,
      warnings: [
        "Event name and link fetched. Add the venue, date, and time.",
      ],
    };
  }
  return extractEventDetails(html, sourceUrl);
}

router.post("/event-import", async (req: Request, res: Response): Promise<void> => {
  const rawUrl: unknown = req.body?.url;
  try {
    res.json(await importEventPage(rawUrl));
  } catch (error) {
    logger.warn(
      {
        error,
        host:
          typeof rawUrl === "string"
            ? (() => {
                try {
                  return new URL(rawUrl).hostname;
                } catch {
                  return undefined;
                }
              })()
            : undefined,
      },
      "Unable to import event page",
    );
    const statusCode =
      error instanceof EventImportError &&
      (error.message.startsWith("Paste the ") ||
        error.message.startsWith("That doesn't look"))
        ? 400
        : error instanceof EventImportError &&
            error.message.startsWith("Please use a public HTTPS")
          ? 422
          : 502;
    res.status(statusCode).json({
      error: error instanceof EventImportError
        ? error.message
        : "We couldn't read that event page. It may be temporarily unavailable or block automatic imports. You can enter the details manually.",
    });
  }
});

export default router;
