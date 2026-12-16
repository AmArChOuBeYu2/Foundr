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
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  { id: 1, title: "Venture basics", subtitle: "Name, sector, and product idea" },
  { id: 2, title: "Target market", subtitle: "Geography, customers, and stage" },
  { id: 3, title: "Research preferences", subtitle: "Budget and optional qualification rules" },
  { id: 4, title: "Review & launch", subtitle: "Confirm details and start research" },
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
    foundrApi
      .getHealth()
      .then(setHealth)
      .catch(() => null);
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
        return "Describe your business idea in at least 10 characters so the research is specific.";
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
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Start New Research</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Answer a few plain-language questions about your venture. You will review all evidence
            before any final report is created.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={fillExampleVenture}>
          Fill Example Brief
        </Button>
      </div>

      {/* Step progress indicator */}
      <nav aria-label="Setup steps" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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
              className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                isCurrent
                  ? "border-primary bg-accent text-accent-foreground"
                  : isDone
                    ? "border-border bg-card text-foreground hover:bg-muted/50 cursor-pointer"
                    : "border-border bg-muted/30 text-muted-foreground cursor-not-allowed opacity-70"
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span>Step {s.id}</span>
                {isDone && <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />}
              </div>
              <div className="mt-0.5 text-xs font-semibold truncate">{s.title}</div>
            </button>
          );
        })}
      </nav>

      {loadedProjectName && (
        <Alert className="border-primary/30 bg-accent/60 text-accent-foreground">
          <AlertTitle className="text-xs font-semibold">
            Pre-filled from saved venture: {loadedProjectName}
          </AlertTitle>
          <AlertDescription className="text-xs">
            Update any field across the steps below, or jump forward to launch a fresh run.
          </AlertDescription>
        </Alert>
      )}

      {liveKeysMissing && (
        <Alert className="border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-200">
          <ShieldAlert className="h-4 w-4 text-amber-700 dark:text-amber-400" />
          <AlertTitle>Live AI / Search Keys Missing on Backend</AlertTitle>
          <AlertDescription className="text-xs leading-relaxed">
            Live research requires <code className="font-mono">GEMINI_API_KEY</code> (or an
            open-weight provider) and <code className="font-mono">TAVILY_API_KEY</code> in{" "}
            <code className="font-mono">backend/.env</code>. You can still preview the review flow
            using the Static Sample option in Advanced preferences on Step 3 or Step 4.
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>{error.code === "CHECK_INPUT" ? "Check your input" : error.code}</AlertTitle>
          <AlertDescription className="text-xs">{error.message}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Step {step} of 4: {STEPS[step - 1].title}
          </CardTitle>
          <CardDescription className="text-xs">{STEPS[step - 1].subtitle}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {step === 1 && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="venture-name" className="text-xs font-semibold text-foreground">
                    Venture name <span className="text-rose-600">*</span>
                  </label>
                  <Input
                    id="venture-name"
                    required
                    minLength={2}
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., AuditFlow"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Working title for your product or startup.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="venture-industry"
                    className="text-xs font-semibold text-foreground"
                  >
                    Industry or sector <span className="text-rose-600">*</span>
                  </label>
                  <Input
                    id="venture-industry"
                    required
                    minLength={2}
                    maxLength={120}
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    placeholder="e.g., B2B Compliance SaaS"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Helps focus market and competitor searches.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="venture-idea" className="text-xs font-semibold text-foreground">
                    What problem are you solving and how? <span className="text-rose-600">*</span>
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
                  placeholder="Describe the customer pain point, what your product does, and who uses it."
                />
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="venture-geo" className="text-xs font-semibold text-foreground">
                    Target geography <span className="text-rose-600">*</span>
                  </label>
                  <Input
                    id="venture-geo"
                    required
                    minLength={2}
                    maxLength={120}
                    value={geography}
                    onChange={(e) => setGeography(e.target.value)}
                    placeholder="e.g., France & Germany, UK, US"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Country or region where you plan to launch first.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="venture-stage" className="text-xs font-semibold text-foreground">
                    Current stage <span className="text-rose-600">*</span>
                  </label>
                  <Select
                    value={businessStage}
                    onValueChange={(val) => setBusinessStage(val as BusinessStage)}
                  >
                    <SelectTrigger id="venture-stage">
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
                    Used to match relevant investor stages and GTM scope.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="venture-customers"
                  className="text-xs font-semibold text-foreground"
                >
                  Target customer organizations <span className="text-rose-600">*</span>
                </label>
                <Input
                  id="venture-customers"
                  required
                  minLength={4}
                  maxLength={500}
                  value={targetCustomers}
                  onChange={(e) => setTargetCustomers(e.target.value)}
                  placeholder="e.g., Mid-market logistics operators and procurement teams"
                />
                <p className="text-[11px] text-muted-foreground">
                  Be specific about company size or industry so customer discovery surfaces
                  relevant organizations.
                </p>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="space-y-1.5">
                <label htmlFor="venture-budget" className="text-xs font-semibold text-foreground">
                  Available validation / launch budget <span className="text-rose-600">*</span>
                </label>
                <Input
                  id="venture-budget"
                  required
                  minLength={1}
                  maxLength={120}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="e.g., Bootstrapped / $5,000"
                />
                <p className="text-[11px] text-muted-foreground">
                  Keeps validation experiments and your 30-day roadmap realistic for your resources.
                </p>
              </div>

              <div className="rounded-lg border border-border bg-muted/30">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((prev) => !prev)}
                  aria-expanded={showAdvanced}
                  className="flex w-full items-center justify-between px-4 py-3 text-xs font-semibold text-foreground hover:bg-muted/50 transition-colors rounded-lg"
                >
                  <span>Advanced settings (customer scoring rules)</span>
                  <ChevronDown
                    className={`h-4 w-4 text-muted-foreground transition-transform ${
                      showAdvanced ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {showAdvanced && (
                  <div className="border-t border-border px-4 py-4 space-y-2">
                    <label
                      htmlFor="venture-criteria"
                      className="text-xs font-semibold text-foreground block"
                    >
                      Customer qualification criteria (one per line, max 6)
                    </label>
                    <Textarea
                      id="venture-criteria"
                      rows={4}
                      value={criteriaText}
                      onChange={(e) => setCriteriaText(e.target.value)}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Each criterion is scored 0–25 transparently for every discovered organization.
                    </p>
                  </div>
                )}
              </div>
            </>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
                  <div>
                    <div className="text-sm font-semibold text-foreground">{name}</div>
                    <div className="text-muted-foreground">
                      {industry} · {geography} · {STAGE_LABELS[businessStage]}
                    </div>
                  </div>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setStep(1)}>
                    Edit basics
                  </Button>
                </div>

                <div>
                  <div className="font-semibold text-foreground">Business idea</div>
                  <p className="mt-1 text-muted-foreground leading-relaxed">{idea}</p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <div className="font-semibold text-foreground">Target customers</div>
                    <p className="mt-0.5 text-muted-foreground">{targetCustomers}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-foreground">Budget</div>
                    <p className="mt-0.5 text-muted-foreground">{budget}</p>
                  </div>
                </div>

                <div>
                  <div className="font-semibold text-foreground">
                    Customer scoring criteria ({criteriaList.length})
                  </div>
                  <ul className="mt-1 list-disc pl-4 text-muted-foreground space-y-0.5">
                    {criteriaList.map((crit, idx) => (
                      <li key={idx}>{crit}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="rounded-md border border-primary/25 bg-accent/50 p-3 text-xs text-accent-foreground">
                <strong>What happens next:</strong> FOUNDR runs four parallel research workstreams
                (Market, Competitors, Customers, and Investors) and pauses automatically so you can
                review and edit the evidence before generating your final report.
              </div>
            </div>
          )}

          {/* Navigation Footer */}
          <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              {step > 1 ? (
                <Button type="button" variant="outline" size="sm" onClick={handleBack} disabled={submitting}>
                  <ArrowLeft className="h-4 w-4 mr-1.5" />
                  Back
                </Button>
              ) : (
                <span className="text-xs text-muted-foreground">Fields marked * are required</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {step < 4 ? (
                <Button type="button" onClick={handleNext}>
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
                    className="text-xs"
                  >
                    <FlaskConical className="h-3.5 w-3.5 mr-1.5 text-amber-600 dark:text-amber-400" />
                    Preview with Static Sample
                  </Button>
                  <Button
                    type="button"
                    disabled={submitting}
                    onClick={() => submitVenture(false)}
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
        </CardContent>
      </Card>
    </div>
  );
}
