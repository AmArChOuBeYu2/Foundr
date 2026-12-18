"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  FlaskConical,
  Loader2,
  ShieldAlert,
  WifiOff,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ApiClientError, foundrApi } from "@/lib/api";
import type { BusinessStage, HealthResponse } from "@/lib/types";

const STEPS = [
  { id: 1, title: "Venture basics", subtitle: "Name, sector, and product value proposition" },
  { id: 2, title: "Target market", subtitle: "Geography, customer profile, and company stage" },
  { id: 3, title: "Research scope", subtitle: "Validation budget and qualification criteria" },
  { id: 4, title: "Review & launch", subtitle: "Inspect your research brief before starting" },
] as const;

const STAGE_LABELS: Record<BusinessStage, string> = {
  idea: "Idea / Discovery",
  pre_seed: "Pre-Seed",
  mvp: "MVP / Pilot",
  seed: "Seed",
  early_revenue: "Early Revenue",
};

export default function NewVenturePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Loading guided venture setup…
        </div>
      }
    >
      <NewVentureWizard />
    </Suspense>
  );
}

function NewVentureWizard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectIdParam = searchParams.get("projectId");

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthUnavailable, setHealthUnavailable] = useState(false);
  const [loadedProjectName, setLoadedProjectName] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [idea, setIdea] = useState("");
  const [geography, setGeography] = useState("");
  const [targetCustomers, setTargetCustomers] = useState("");
  const [businessStage, setBusinessStage] = useState<BusinessStage>("mvp");
  const [budget, setBudget] = useState("Bootstrapped / < $10k");
  const [criteriaText, setCriteriaText] = useState(
    "Clear alignment with target customer profile\nOperates within target geography and sector\nObservable pain point or relevant workflow footprint",
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  useEffect(() => {
    let active = true;
    foundrApi
      .getHealth()
      .then((data) => {
        if (!active) return;
        setHealth(data);
        setHealthUnavailable(false);
      })
      .catch(() => {
        if (active) setHealthUnavailable(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!projectIdParam) return;
    let active = true;
    foundrApi
      .getProject(projectIdParam)
      .then((proj) => {
        if (!active) return;
        setLoadedProjectName(proj.name);
        setName(proj.name);
        setIdea(proj.idea);
        setIndustry(proj.industry);
        setGeography(proj.geography);
        setTargetCustomers(proj.target_customers);
        setBusinessStage(proj.business_stage);
        setBudget(proj.budget);
        if (proj.qualification_criteria.length > 0) {
          setCriteriaText(proj.qualification_criteria.join("\n"));
        }
      })
      .catch((err) => {
        if (!active) return;
        setError({
          code: err instanceof ApiClientError ? err.code : "PREFILL_ERROR",
          message:
            err instanceof Error
              ? `Could not load project brief to prefill: ${err.message}`
              : "Could not load project brief to prefill.",
        });
      });
    return () => {
      active = false;
    };
  }, [projectIdParam]);

  const liveKeysMissing =
    health !== null &&
    ((health.llm_provider === "gemini" && !health.gemini_configured) || !health.tavily_configured);

  function validateStep(targetStep: number): string | null {
    if (targetStep === 1) {
      if (name.trim().length < 2) return "Enter a venture name (at least 2 characters).";
      if (industry.trim().length < 2) return "Enter an industry or sector (at least 2 characters).";
      if (idea.trim().length < 10)
        return "Describe your business idea in at least 10 characters so search agents can target real evidence.";
    }
    if (targetStep === 2) {
      if (geography.trim().length < 2)
        return "Enter a target geography (at least 2 characters, e.g., Germany & France).";
      if (targetCustomers.trim().length < 4)
        return "Describe your target customer segment (at least 4 characters).";
    }
    if (targetStep === 3) {
      if (budget.trim().length < 1) return "Enter your available validation or launch budget.";
    }
    return null;
  }

  function handleNext() {
    const issue = validateStep(step);
    if (issue) {
      setError({ code: "CHECK_INPUT", message: issue });
      return;
    }
    setError(null);
    setStep((prev) => (prev < 4 ? ((prev + 1) as 1 | 2 | 3 | 4) : prev));
  }

  function handleBack() {
    setError(null);
    setStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3 | 4) : prev));
  }

  function fillExampleVenture() {
    setLoadedProjectName(null);
    setError(null);
    setName("LedgerGuard AI");
    setIndustry("B2B Supply Chain & Compliance SaaS");
    setIdea(
      "Automated supplier compliance and invoice verification workspace with mandatory human sign-off for mid-market European logistics companies.",
    );
    setGeography("France & Germany");
    setTargetCustomers("Mid-market freight forwarders and 3PL logistics operators");
    setBusinessStage("mvp");
    setBudget("Bootstrapped / $5,000");
  }

  async function submitVenture(useDemoFixture: boolean) {
    for (const s of [1, 2, 3] as const) {
      const issue = validateStep(s);
      if (issue) {
        setStep(s);
        setError({ code: "CHECK_INPUT", message: issue });
        return;
      }
    }

    setError(null);
    setSubmitting(true);
    try {
      const criteria = criteriaText
        .split("\n")
        .map((c) => c.trim())
        .filter(Boolean)
        .slice(0, 6);

      const result = await foundrApi.startResearch({
        use_demo_fixture: useDemoFixture,
        venture: {
          name: name.trim(),
          idea: idea.trim(),
          industry: industry.trim(),
          geography: geography.trim(),
          target_customers: targetCustomers.trim(),
          business_stage: businessStage,
          budget: budget.trim(),
          qualification_criteria: criteria,
        },
      });
      router.push(`/research/${result.research_id}`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({ code: err.code, message: err.message });
      } else {
        setError({
          code: "REQUEST_ERROR",
          message: err instanceof Error ? err.message : "Failed to start research run.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  const criteriaList = criteriaText
    .split("\n")
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 6);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border/70 pb-5">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-primary">
            New Research Brief
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            Configure Venture Investigation
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Specify your venture scope once. All evidence pauses for founder review before final
            report synthesis.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={fillExampleVenture}
          className="h-9 rounded-xl border-border bg-secondary/75"
        >
          Fill Example Brief
        </Button>
      </div>

      {/* Connected Cosmic Step Rail */}
      <nav aria-label="Setup steps" className="cosmic-card overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border/70">
          {STEPS.map((s) => {
            const isCurrent = step === s.id;
            const isDone = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (s.id < step) {
                    setError(null);
                    setStep(s.id);
                  }
                }}
                disabled={s.id > step}
                className={`relative px-4 py-3.5 text-left transition-all ${
                  isCurrent
                    ? "bg-gradient-to-b from-violet-500/18 to-purple-500/5 text-foreground"
                    : isDone
                      ? "text-foreground hover:bg-secondary/60 cursor-pointer"
                      : "text-muted-foreground/70 cursor-not-allowed"
                }`}
              >
                {isCurrent && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-violet-400 via-primary to-purple-500 shadow-[0_0_12px_rgba(139,92,246,0.7)]"
                  />
                )}
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className={isCurrent ? "text-primary font-semibold" : "text-muted-foreground"}>
                    0{s.id}
                  </span>
                  {isDone && (
                    <Check
                      className="h-3.5 w-3.5 text-emerald-600 dark:text-lime-400"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div className="mt-1 text-xs font-semibold truncate">{s.title}</div>
              </button>
            );
          })}
        </div>
      </nav>

      {loadedProjectName && (
        <Alert className="rounded-2xl border-primary/35 bg-primary/10 text-foreground">
          <AlertTitle className="text-xs font-semibold text-primary">
            Pre-filled from saved venture: {loadedProjectName}
          </AlertTitle>
          <AlertDescription className="text-xs text-muted-foreground">
            Adjust any parameters below or proceed to Step 4 to launch a fresh research run.
          </AlertDescription>
        </Alert>
      )}

      {healthUnavailable && (
        <Alert variant="destructive" className="rounded-2xl">
          <WifiOff className="h-4 w-4" />
          <AlertTitle>Backend API Unavailable</AlertTitle>
          <AlertDescription className="text-xs">
            Cannot reach <code className="font-mono">{foundrApi.baseUrl}</code>. Ensure the FastAPI
            server is running before launching research.
          </AlertDescription>
        </Alert>
      )}

      {liveKeysMissing && (
        <Alert className="rounded-2xl border-amber-400/40 bg-amber-500/10 text-amber-950 dark:text-amber-200">
          <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          <AlertTitle>Live AI / Search Keys Missing on Backend</AlertTitle>
          <AlertDescription className="text-xs leading-relaxed">
            Live research requires <code className="font-mono">GEMINI_API_KEY</code> (or an
            open-weight provider) and <code className="font-mono">TAVILY_API_KEY</code> in{" "}
            <code className="font-mono">backend/.env</code>. You can still preview the end-to-end
            workflow using <strong>Preview with Static Sample</strong> on Step 4.
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>{error.code === "CHECK_INPUT" ? "Check your input" : error.code}</AlertTitle>
          <AlertDescription className="text-xs">{error.message}</AlertDescription>
        </Alert>
      )}

      {/* Main Step Surface */}
      <section className="cosmic-card overflow-hidden">
        <div className="border-b border-border/70 px-6 py-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-foreground">
              Step {step} of 4 — {STEPS[step - 1].title}
            </h2>
            <span className="rounded-full border border-border bg-secondary/70 px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground">
              {step} / 4
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{STEPS[step - 1].subtitle}</p>
        </div>

        <div className="p-6 space-y-5">
          {step === 1 && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="venture-name" className="text-xs font-semibold text-foreground">
                    Venture name <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    id="venture-name"
                    required
                    minLength={2}
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., AuditFlow"
                    className="h-10 rounded-xl bg-background/70"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Working name for your product or startup.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="venture-industry"
                    className="text-xs font-semibold text-foreground"
                  >
                    Industry or sector <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    id="venture-industry"
                    required
                    minLength={2}
                    maxLength={120}
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    placeholder="e.g., B2B Compliance SaaS"
                    className="h-10 rounded-xl bg-background/70"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Guides market trend queries and competitor discovery.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="venture-idea" className="text-xs font-semibold text-foreground">
                    Problem statement &amp; product approach <span className="text-rose-500">*</span>
                  </label>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {idea.trim().length} / 2000
                  </span>
                </div>
                <Textarea
                  id="venture-idea"
                  required
                  minLength={10}
                  maxLength={2000}
                  rows={4}
                  value={idea}
                  onChange={(e) => setIdea(e.target.value)}
                  placeholder="Describe the customer pain point, what your product automates or solves, and why buyers switch."
                  className="rounded-xl bg-background/70"
                />
                <p className="text-[11px] text-muted-foreground">
                  Clear specifics prevent generic AI search queries and surface closer competitors.
                </p>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="venture-geo" className="text-xs font-semibold text-foreground">
                    Target geography <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    id="venture-geo"
                    required
                    minLength={2}
                    maxLength={120}
                    value={geography}
                    onChange={(e) => setGeography(e.target.value)}
                    placeholder="e.g., France & Germany, UK, US"
                    className="h-10 rounded-xl bg-background/70"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Initial country or region for customers and investors.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="venture-stage" className="text-xs font-semibold text-foreground">
                    Current stage <span className="text-rose-500">*</span>
                  </label>
                  <Select
                    value={businessStage}
                    onValueChange={(val) => setBusinessStage(val as BusinessStage)}
                  >
                    <SelectTrigger id="venture-stage" className="h-10 rounded-xl bg-background/70">
                      <SelectValue placeholder="Select stage" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="idea">Idea / Discovery</SelectItem>
                      <SelectItem value="pre_seed">Pre-Seed</SelectItem>
                      <SelectItem value="mvp">MVP / Pilot</SelectItem>
                      <SelectItem value="seed">Seed</SelectItem>
                      <SelectItem value="early_revenue">Early Revenue</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground">
                    Calibrates investor thesis alignment and roadmap cadence.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="venture-customers"
                  className="text-xs font-semibold text-foreground"
                >
                  Target customer organizations <span className="text-rose-500">*</span>
                </label>
                <Input
                  id="venture-customers"
                  required
                  minLength={4}
                  maxLength={500}
                  value={targetCustomers}
                  onChange={(e) => setTargetCustomers(e.target.value)}
                  placeholder="e.g., Mid-market logistics operators and procurement teams"
                  className="h-10 rounded-xl bg-background/70"
                />
                <p className="text-[11px] text-muted-foreground">
                  Specify segment size, vertical, or operational profile so Customer Discovery finds
                  real organizations.
                </p>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="space-y-1.5">
                <label htmlFor="venture-budget" className="text-xs font-semibold text-foreground">
                  Validation &amp; launch budget <span className="text-rose-500">*</span>
                </label>
                <Input
                  id="venture-budget"
                  required
                  minLength={1}
                  maxLength={120}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="e.g., Bootstrapped / $5,000"
                  className="h-10 rounded-xl bg-background/70"
                />
                <p className="text-[11px] text-muted-foreground">
                  Keeps validation experiments and your 30-day execution plan realistic.
                </p>
              </div>

              <div className="rounded-xl border border-border/80 bg-secondary/40">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((prev) => !prev)}
                  aria-expanded={showAdvanced}
                  className="flex w-full items-center justify-between px-4 py-3 text-xs font-semibold text-foreground hover:bg-secondary/70 transition-colors rounded-xl"
                >
                  <span>Advanced settings (customer scoring criteria)</span>
                  <ChevronDown
                    className={`h-4 w-4 text-muted-foreground transition-transform ${
                      showAdvanced ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {showAdvanced && (
                  <div className="border-t border-border/70 px-4 py-4 space-y-2">
                    <label
                      htmlFor="venture-criteria"
                      className="text-xs font-semibold text-foreground block"
                    >
                      Qualification criteria (one per line, up to 6)
                    </label>
                    <Textarea
                      id="venture-criteria"
                      rows={4}
                      value={criteriaText}
                      onChange={(e) => setCriteriaText(e.target.value)}
                      className="rounded-xl bg-background/70 text-xs"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Customer Discovery scores every candidate organization cleanly against these
                      rules.
                    </p>
                  </div>
                )}
              </div>
            </>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="rounded-xl border border-border/80 bg-secondary/35 overflow-hidden text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-secondary/60 px-4 py-3">
                  <div>
                    <div className="text-sm font-semibold text-foreground">{name}</div>
                    <div className="text-muted-foreground">
                      {industry} · {geography} · {STAGE_LABELS[businessStage]}
                    </div>
                  </div>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setStep(1)}>
                    Edit brief
                  </Button>
                </div>

                <div className="divide-y divide-border/70">
                  <div className="px-4 py-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Problem &amp; Approach
                    </div>
                    <p className="mt-1 text-foreground leading-relaxed">{idea}</p>
                  </div>

                  <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-border/70">
                    <div className="px-4 py-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Target Customers
                        </span>
                        <button
                          type="button"
                          onClick={() => setStep(2)}
                          className="text-[11px] font-medium text-primary hover:underline"
                        >
                          Edit
                        </button>
                      </div>
                      <p className="mt-1 text-foreground">{targetCustomers}</p>
                    </div>

                    <div className="px-4 py-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Budget
                        </span>
                        <button
                          type="button"
                          onClick={() => setStep(3)}
                          className="text-[11px] font-medium text-primary hover:underline"
                        >
                          Edit
                        </button>
                      </div>
                      <p className="mt-1 text-foreground">{budget}</p>
                    </div>
                  </div>

                  <div className="px-4 py-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Customer Scoring Criteria ({criteriaList.length})
                    </div>
                    <ul className="mt-1.5 list-disc pl-4 text-foreground/90 space-y-0.5">
                      {criteriaList.map((crit, idx) => (
                        <li key={idx}>{crit}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-xs text-foreground">
                <strong className="font-semibold text-primary">Execution plan:</strong> Four
                parallel agents will query public sources, validate citations, and pause
                automatically at the <strong className="font-semibold">Founder Review Gate</strong>{" "}
                before any report is synthesized.
              </div>
            </div>
          )}

          {/* Step Navigation Footer */}
          <div className="flex flex-col gap-3 border-t border-border/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              {step > 1 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleBack}
                  disabled={submitting}
                  className="h-9 rounded-xl"
                >
                  <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
                  Back
                </Button>
              ) : (
                <span className="text-xs text-muted-foreground">Fields marked * are required</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {step < 4 ? (
                <Button
                  type="button"
                  onClick={handleNext}
                  className="cosmic-btn-primary h-9 rounded-xl px-4 text-xs font-semibold"
                >
                  Continue
                  <ArrowRight className="h-4 w-4 ml-1.5" />
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={submitting}
                    onClick={() => submitVenture(true)}
                    className="h-9 rounded-xl text-xs"
                  >
                    <FlaskConical className="h-3.5 w-3.5 mr-1.5 text-amber-500" />
                    Preview with Static Sample
                  </Button>
                  <Button
                    type="button"
                    disabled={submitting}
                    onClick={() => submitVenture(false)}
                    className="cosmic-btn-primary h-9 rounded-xl px-4 text-xs font-semibold"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Starting Research…
                      </>
                    ) : (
                      <>
                        Start Live Research
                        <ArrowRight className="h-4 w-4 ml-2" />
                      </>
                    )}
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
