import {
  DataSource,
  Entity,
  Column,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  Index,
} from "typeorm";
import {
  Injectable,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import { createClient } from "redis";
import {
  validatePayload,
  Command,
  State,
  decide,
  opening,
  view,
} from "./night";
import { Counter } from "prom-client";
@Entity()
export class Campaign {
  @PrimaryColumn() id!: string;
  @Column("simple-json") state!: State;
}
@Entity()
@Index(["campaign", "version"], { unique: true })
@Index(["campaign", "key"], { unique: true })
export class Decision {
  @PrimaryGeneratedColumn() seq!: number;
  @Column() campaign!: string;
  @Column() version!: number;
  @Column() actor!: string;
  @Column() key!: string;
  @Column("simple-json") command!: Command;
  @Column("simple-json") snapshot!: State;
  @Column("simple-json", { nullable: true }) response?: ReturnType<typeof view>;
  @Column({ nullable: true, type: "varchar" }) requestId?: string;
  @Column() at!: string;
}
const url = process.env.DATABASE_URL;
const common = { entities: [Campaign, Decision], synchronize: !url };
export const db = new DataSource(
  url
    ? { type: "postgres", url, ...common }
    : {
        type: "sqljs",
        location: process.env.DB_FILE || "umbra.sqlite",
        autoSave: true,
        ...common,
      },
);
const hits = new Counter({
  name: "umbra_cache_reads_total",
  help: "Read paths",
  labelNames: ["result"],
});
const commits = new Counter({
  name: "umbra_decisions_total",
  help: "Decisions",
  labelNames: ["action"],
});
const cache = process.env.REDIS_URL
  ? createClient({ url: process.env.REDIS_URL, disableOfflineQueue: true })
  : null;
cache?.on("error", () => console.warn("Cache offline"));
export async function init() {
  await db.initialize();
  if (cache)
    void cache.connect().catch(() => console.warn("Cache unavailable"));
}
@Injectable()
export class Ledger {
  private tail = Promise.resolve();
  async events(id: string) {
    return db
      .getRepository(Decision)
      .find({ where: { campaign: id }, order: { version: "ASC" } });
  }
  async read(id: string, cut?: number) {
    const campaign = await db.getRepository(Campaign).findOneBy({ id });
    const latest = campaign?.state ?? opening();
    const version = cut ?? latest.version;
    if (
      !Number.isSafeInteger(version) ||
      version < 0 ||
      version > latest.version
    )
      throw new BadRequestException("Unknown version");
    if (!campaign) return view(latest);
    const k = "umbra:v2:" + id + ":" + version;
    const cached = cache?.isReady ? await cache.get(k).catch(() => null) : null;
    if (cached) {
      try {
        const data = JSON.parse(cached);
        if (
          data.version === version &&
          data.catalogue === latest.catalogue &&
          data.model.version === latest.model.version
        ) {
          hits.inc({ result: "hit" });
          return data as ReturnType<typeof view>;
        }
      } catch {}
    }
    hits.inc({ result: "miss" });
    const state =
      version === latest.version
        ? latest
        : version === 0
          ? {
              ...opening(),
              world: latest.world,
              catalogue: latest.catalogue,
              model: latest.model,
              release: latest.release,
            }
          : (
              await db
                .getRepository(Decision)
                .findOneByOrFail({ campaign: id, version })
            ).snapshot;
    const data = view(state);
    if (cache?.isReady)
      await cache.set(k, JSON.stringify(data), { EX: 20 }).catch(() => null);
    return data;
  }
  async apply(id: string, c: Command, actor: string, requestId?: string) {
    validatePayload(c);
    const canonical = (cmd: Command) =>
      JSON.stringify({ ...cmd, sites: cmd.sites?.slice().sort() }, [
        "action",
        "key",
        "version",
        "sites",
        "station",
        "kind",
        "revision",
        "start",
        "end",
      ]);
    let accepted = false;
    const run = () =>
      db.transaction(async (manager) => {
        const repo = manager.getRepository(Campaign);
        if (url) await manager.query("SET LOCAL lock_timeout = '3s'");
        if (url)
          await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
            id,
          ]);
        let night = await repo.findOne({
          where: { id },
          ...(url ? { lock: { mode: "pessimistic_write" as const } } : {}),
        });
        if (!night) night = repo.create({ id, state: opening() });
        const journal = manager.getRepository(Decision);
        const prev = await journal.findOneBy({ campaign: id, key: c.key });
        if (prev) {
          if (prev.actor !== actor || canonical(prev.command) !== canonical(c))
            throw new ConflictException("Key taken");
          return prev.response ?? view(prev.snapshot);
        }
        night.state = decide(night.state, c, actor);
        await repo.save(night);
        const response = view(night.state);
        accepted = true;
        await journal.insert({
          requestId,
          response,
          campaign: id,
          version: night.state.version,
          key: c.key,
          actor,
          command: c,
          snapshot: night.state,
          at: new Date().toISOString(),
        });
        return response;
      });
    const op = url ? run() : this.tail.then(run);
    if (!url)
      this.tail = op.then(
        () => {},
        () => {},
      );
    const state = await op;
    if (accepted) commits.inc({ action: c.action });

    return state;
  }
}
