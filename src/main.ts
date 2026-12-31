import { compare as comparePlans, review } from "./compare";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import {
  Body,
  Controller,
  Get,
  Post,
  UseGuards,
  Module,
  Param,
  Query,
  Req,
  Injectable,
  ExecutionContext,
  BadRequestException,
  UnauthorizedException,
  ValidationPipe,
  Header,
} from "@nestjs/common";
import { static as files, Request, Response, NextFunction } from "express";
import { compare, hashSync } from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomUUID, randomBytes } from "node:crypto";
import { hostname } from "node:os";
import { collectDefaultMetrics, register, Histogram } from "prom-client";
import { init, db, Ledger } from "./store";
import { Command, Login } from "./night";
import {
  sky,
  calibration,
  prediction,
  probability,
  model,
  search,
  evaluate,
} from "./sky";
function cut(at?: string) {
  if (at === undefined) return undefined;
  if (!/^\d+$/.test(at)) throw new BadRequestException("Invalid version");
  return Number(at);
}
const instance = process.env.INSTANCE || hostname();
const secret = process.env.JWT_SECRET || randomBytes(48).toString("hex");
if (
  process.env.DATABASE_URL &&
  (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
)
  throw new Error("Set a shared signing key");
const credentials = new Map(
  ["director", "observer", "analyst"].map((role) => {
    const pass = process.env[role.toUpperCase() + "_PASSWORD"];
    if (process.env.DATABASE_URL && !pass)
      throw new Error("Configure role passwords");
    return [role, hashSync(pass || role + "-local", 10)];
  }),
);
const auth = { issuer: "umbra", audience: "console" };
const latency = new Histogram({
  name: "umbra_http_seconds",
  help: "HTTP latency",
  labelNames: ["method", "status"],
  buckets: [0.005, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
});
collectDefaultMetrics();
@Injectable()
class Session {
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    try {
      if (!req.headers.authorization?.startsWith("Bearer "))
        throw new UnauthorizedException();
      const payload = jwt.verify(
        (req.headers.authorization || "").replace(/^Bearer /, ""),
        secret,
        { ...auth, algorithms: ["HS256"] },
      );
      req.actor = payload.sub;
    } catch {
      throw new UnauthorizedException();
    }
    if (req.params.id && !/^[a-z0-9-]{1,40}$/.test(req.params.id))
      throw new BadRequestException("Invalid campaign");
    return true;
  }
}
@Controller()
class Public {
  @Get("health") async health() {
    await db.query("SELECT 1");
    return {
      release: process.env.RELEASE || "umbra-2",
      ok: true,
      node: instance,
    };
  }
  @Get("metrics")
  @Header("Content-Type", "text/plain; version=0.0.4")
  metrics() {
    return register.metrics();
  }
  @Post("login") async login(@Body() input: Login) {
    if (!(await compare(input.password, credentials.get(input.name)!)))
      throw new UnauthorizedException();
    return {
      role: input.name,
      token: jwt.sign({}, secret, {
        ...auth,
        subject: input.name,
        expiresIn: "45m",
      }),
    };
  }
}
@Controller("api")
@UseGuards(Session)
class ConsoleApi {
  constructor(private readonly ledger: Ledger) {}
  @Get("calibration") weather(
    @Query("station") s?: string,
    @Query("zone") z?: string,
  ) {
    return calibration(s, z);
  }
  @Get("night/:id/export") async publication(
    @Param("id") id: string,
    @Query("at") at?: string,
  ) {
    const state = await this.ledger.read(id, cut(at));
    return {
      campaign: id,
      state,
      review: review(state),
      events: (await this.ledger.events(id)).slice(0, state.version),
    };
  }
  @Get("sky") catalogue() {
    return {
      ...sky,
      model,
      stations: sky.stations.map((s) => ({
        ...s,
        p: probability(s),
        predictions: sky.hypotheses.map((h) => prediction(s, h, sky.speed)),
      })),
    };
  }
  @Get("night/:id/plans") async preview(
    @Param("id") id: string,
    @Query("exclude") exclude = "",
    @Query("extra") extra = "0",
    @Query("sites") sites?: string,
    @Query("at") at?: string,
  ) {
    const state = await this.ledger.read(id, cut(at));
    return comparePlans(
      exclude.split(","),
      Number(extra),
      sites?.split(","),
      state,
    );
  }
  @Get("night/:id/score") async manual(
    @Param("id") id: string,
    @Query("sites") sites = "",
  ) {
    return evaluate((await this.ledger.read(id)).world, sites.split(","));
  }
  @Get("search") solve(@Query("exclude") exclude = "") {
    return { model: model.version, ...search(sky, exclude.split(",")) };
  }
  @Get("compare") plans(
    @Query("exclude") exclude = "",
    @Query("extra") extra = "0",
    @Query("sites") sites?: string,
  ) {
    return comparePlans(exclude.split(","), Number(extra), sites?.split(","));
  }
  @Get("night/:id/review") async review(
    @Param("id") id: string,
    @Query("cloud") cloud: string,
    @Query("omit") omit?: string,
    @Query("at") at?: string,
  ) {
    return review(await this.ledger.read(id, cut(at)), omit, cloud === "1");
  }
  @Get("score") score(@Query("sites") sites = "") {
    return evaluate(sky, sites.split(","));
  }
  @Get("night/:id") state(@Param("id") id: string, @Query("at") at?: string) {
    return this.ledger.read(id, cut(at));
  }
  @Get("night/:id/events") events(@Param("id") id: string) {
    return this.ledger.events(id);
  }
  @Post("night/:id") command(
    @Param("id") id: string,
    @Body() c: Command,
    @Req() req: Request & { actor: string },
  ) {
    return this.ledger.apply(
      id,
      c,
      req.actor,
      String(req.res!.getHeader("X-Request-Id")),
    );
  }
}
@Module({ controllers: [Public, ConsoleApi], providers: [Session, Ledger] })
class App {}
async function main() {
  await init();
  const app = await NestFactory.create(App);
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.use((req: Request, res: Response, next: NextFunction) => {
    const request = randomUUID(),
      stop = latency.startTimer();
    res.setHeader("X-Request-Id", request);
    res.setHeader("X-Node", instance);
    res.on("finish", () => {
      const seconds = stop({
        method: req.method,
        status: String(res.statusCode),
      });
      console.log(
        JSON.stringify({
          request,
          node: instance,
          method: req.method,
          path: req.path,
          status: res.statusCode,
          seconds,
        }),
      );
    });
    next();
  });
  app.use(files("public"));
  await app.listen(
    Number(process.env.PORT || 3000),
    process.env.HOST || "127.0.0.1",
  );
}
void main();
