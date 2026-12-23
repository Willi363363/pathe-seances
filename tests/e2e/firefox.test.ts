import { type ChildProcess, spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type FakePathe, FILMS, startFakePathe } from "../mock/pathe-server";

/**
 * L'extension dans un vrai Firefox. Playwright ne sait pas y charger d'extension : on parle
 * donc directement WebDriver BiDi. Ignoré si FIREFOX_BIN n'est pas défini.
 */
const FIREFOX = process.env.FIREFOX_BIN;
const EXTENSION = resolve(".output/firefox-mv3");

/** Client WebDriver BiDi réduit au strict nécessaire. */
class Bidi {
  private id = 0;
  private readonly socket: WebSocket;
  private readonly pending = new Map<number, (message: any) => void>();

  private constructor(socket: WebSocket) {
    this.socket = socket;
    socket.onmessage = (event) => {
      const message = JSON.parse(String(event.data));
      this.pending.get(message.id)?.(message);
      this.pending.delete(message.id);
    };
  }

  static async connect(url: string): Promise<Bidi> {
    const socket = new WebSocket(url);
    await new Promise((ok, fail) => {
      socket.onopen = ok;
      socket.onerror = fail;
    });
    return new Bidi(socket);
  }

  async send(method: string, params: object): Promise<any> {
    const id = ++this.id;
    const reply = new Promise<any>((done) => this.pending.set(id, done));
    this.socket.send(JSON.stringify({ id, method, params }));
    const message = await reply;
    if (message.type === "error") throw new Error(`${method} : ${message.message}`);
    return message.result;
  }

  close() {
    this.socket.close();
  }
}

describe.skipIf(!FIREFOX)("Firefox", () => {
  let pathe: FakePathe;
  let profile: string;
  let firefox: ChildProcess;
  let bidi: Bidi;

  beforeAll(async () => {
    pathe = await startFakePathe();
    profile = await mkdtemp(join(tmpdir(), "pathe-firefox-"));
    const prefs = {
      // Tout pathe.fr part vers le faux serveur local.
      "network.dns.localDomains": "www.pathe.fr,s.pathe.fr",
      "network.socket.forcePort": `443=${pathe.port}`,
      "network.proxy.type": 0,
      "browser.shell.checkDefaultBrowser": false,
      "datareporting.policy.dataSubmissionEnabled": false,
    };
    await writeFile(
      join(profile, "user.js"),
      Object.entries(prefs)
        .map(([key, value]) => `user_pref(${JSON.stringify(key)}, ${JSON.stringify(value)});`)
        .join("\n"),
    );
    firefox = spawn(
      FIREFOX!,
      ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port", "0"],
      { stdio: ["ignore", "ignore", "pipe"] },
    );
    const url = await new Promise<string>((done) => {
      let output = "";
      firefox.stderr!.on("data", (chunk) => {
        output += chunk;
        const match = /WebDriver BiDi listening on (ws:\/\/\S+)/.exec(output);
        if (match) done(match[1]!);
      });
    });
    bidi = await Bidi.connect(`${url}/session`);
    await bidi.send("session.new", {
      capabilities: { alwaysMatch: { acceptInsecureCerts: true } },
    });
    await bidi.send("webExtension.install", {
      extensionData: { type: "path", path: EXTENSION },
    });
  });

  afterAll(async () => {
    // Sous Windows, tuer le processus lancé laisserait vivre le vrai Firefox : on lui demande.
    const exited = firefox && new Promise((done) => firefox.once("exit", done));
    await bidi?.send("browser.close", {}).catch(() => firefox.kill());
    await exited;
    bidi?.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    await pathe.close();
  });

  const contexts = async (): Promise<{ context: string; url: string }[]> =>
    (await bidi.send("browsingContext.getTree", { maxDepth: 0 })).contexts;

  const evaluate = async (context: string, expression: string): Promise<unknown> => {
    const { result, exceptionDetails } = await bidi.send("script.evaluate", {
      target: { context },
      expression,
      awaitPromise: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.text);
    return result.value;
  };
  const goto = (context: string, url: string) =>
    bidi.send("browsingContext.navigate", { context, url, wait: "complete" });

  const ui = (tag: string) => `document.querySelector("${tag}")?.shadowRoot`;
  const screenText = (context: string) =>
    evaluate(context, `${ui("pathe-seances")}?.querySelector(".app")?.textContent ?? ""`);
  const waitForText = (context: string, text: string) =>
    expect.poll(() => screenText(context), { timeout: 10_000 }).toContain(text);

  it("affiche les séances et le plan sur s.pathe.fr", async () => {
    const [tab] = await contexts();
    const film = `#pathe-seances?film=${FILMS.main}`;
    await goto(tab!.context, `https://s.pathe.fr/fr/V3335S1001/booking${film}`);
    await waitForText(tab!.context, "COMPLET");
    await waitForText(tab!.context, "141 places libres / 143 (dont 4 PMR)");
    const seats = `${ui("pathe-seances")}.querySelectorAll(".seatmap .seat").length`;
    expect(await evaluate(tab!.context, seats)).toBe(143);
  });

  it("s'ouvre depuis une page film de www.pathe.fr", async () => {
    const [tab] = await contexts();
    await goto(tab!.context, `https://www.pathe.fr/films/${FILMS.other}`);
    const button = `${ui("pathe-seances-bouton")}?.querySelector("button")`;
    await expect
      .poll(() => evaluate(tab!.context, `${button}?.textContent`), { timeout: 10_000 })
      .toBe("Voir les places");
    await evaluate(tab!.context, `${button}.click()`);
    await expect.poll(async () => (await contexts()).length, { timeout: 10_000 }).toBe(2);
    const opened = (await contexts()).find((c) => c.context !== tab!.context)!;
    await waitForText(opened.context, "84 places libres / 84");
  });

  it("tient sur un écran de téléphone", async () => {
    const { context } = await bidi.send("browsingContext.create", { type: "tab" });
    await bidi.send("browsingContext.setViewport", {
      context,
      viewport: { width: 390, height: 800 },
    });
    await goto(
      context,
      `https://s.pathe.fr/fr/V3335S1001/booking#pathe-seances?film=${FILMS.main}`,
    );
    await waitForText(context, "8 places");
    const count = (selector: string) =>
      evaluate(context, `${ui("pathe-seances")}.querySelectorAll("${selector}").length`);
    expect(await count(".plan")).toBe(0);
    await evaluate(context, `${ui("pathe-seances")}.querySelector(".showtimes .fits").click()`);
    await waitForText(context, "141 places libres / 143");
    await evaluate(context, "history.back()");
    await expect.poll(() => count(".plan"), { timeout: 10_000 }).toBe(0);
  });
});
