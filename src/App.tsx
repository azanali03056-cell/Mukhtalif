import React, { useState, useEffect, useRef, useMemo, Component } from 'react';
import { BrowserRouter as Router, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  FileText,
  History,
  Settings,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ChevronLeft,
  Download,
  Trash2,
  Search,
  ArrowUpDown,
  Check,
  RefreshCw,
  X,
  AlertCircle,
  MessageSquare,
  Pencil,
  Copy,
  Eye,
  EyeOff,
  LogOut,
  Loader2,
  Image as ImageIcon,
  ShieldCheck
} from 'lucide-react';
import { db, auth } from './lib/firebase';
import { onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signOut, User } from 'firebase/auth';
import { collection, query, where, orderBy, getDocs, addDoc, updateDoc, deleteDoc, doc, serverTimestamp, limit, startAfter, QueryDocumentSnapshot, writeBatch } from 'firebase/firestore';
import { transformChaos, TransformationMode } from './lib/gemini';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { jsPDF } from 'jspdf';
import { toPng } from 'html-to-image';
import JSZip from 'jszip';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const SYSTEM_KEY_ACTIVE = typeof process !== 'undefined' && process.env && !!process.env.GEMINI_API_KEY;

// --- Shared Brand & Icons ---

const BrandMark = ({ className = "w-7 h-7" }: { className?: string }) => (
  <svg viewBox="0 0 32 32" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect width="32" height="32" rx="6" fill="#0F172A" />
    <path
      d="M9 22V10l7 6 7-6v12"
      stroke="#FFFFFF"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
  </svg>
);

// --- Layout Shell (3-Zone Top Bar Contract) ---

const Layout = ({ children, user }: { children: React.ReactNode; user: User | null }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const navItems = [
    { icon: FileText, path: '/', label: 'Workspace' },
    { icon: History, path: '/history', label: 'History' },
    { icon: Settings, path: '/settings', label: 'Settings' },
  ];

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' || location.pathname === '/output' : location.pathname === path;

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur-sm border-b border-border-subtle">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BrandMark className="w-7 h-7" />
            <span className="font-display font-semibold text-base tracking-tight text-ink">
              Mukhtalif
            </span>
          </button>

          {/* Zone 2: Clean Typography Nav Links */}
          <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
            {navItems.map((item) => {
              const active = isActive(item.path);
              return (
                <button
                  key={item.path}
                  onClick={() => navigate(item.path)}
                  className={cn(
                    "relative h-16 flex items-center text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer",
                    active ? "text-ink" : "text-ink-secondary hover:text-ink"
                  )}
                >
                  {item.label}
                  {active && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-accent" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            {user && !user.isAnonymous ? (
              <button
                onClick={() => navigate('/settings')}
                className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-md hover:bg-surface-muted transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <div className="w-7 h-7 rounded-full overflow-hidden border border-border-strong bg-surface-muted flex items-center justify-center text-xs font-medium text-ink">
                  {user.photoURL ? (
                    <img src={user.photoURL} alt={user.displayName || 'Account'} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    user.displayName?.[0] || 'U'
                  )}
                </div>
                <span className="hidden sm:inline text-sm font-medium text-ink max-w-[120px] truncate">
                  {user.displayName?.split(' ')[0] || 'Account'}
                </span>
              </button>
            ) : (
              <button
                onClick={() => navigate('/settings')}
                className="px-3.5 py-2 text-sm font-medium text-white bg-accent rounded-md hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-5 sm:px-8 py-10 sm:py-14 pb-28 md:pb-16">
        {children}
      </main>

      <footer className="hidden md:block border-t border-border-subtle bg-surface">
        <div className="max-w-5xl mx-auto px-8 py-6 flex items-center justify-between text-xs text-ink-muted">
          <span>Mukhtalif · Project brief and contract generator</span>
          <div className="flex items-center gap-6">
            <button onClick={() => navigate('/')} className="hover:text-ink transition-colors cursor-pointer">Workspace</button>
            <button onClick={() => navigate('/history')} className="hover:text-ink transition-colors cursor-pointer">History</button>
            <button onClick={() => navigate('/settings')} className="hover:text-ink transition-colors cursor-pointer">Settings</button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-surface border-t border-border-subtle z-50 h-16 px-4 grid grid-cols-3">
        {navItems.map((item) => {
          const active = isActive(item.path);
          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={cn(
                "flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer",
                active ? "text-accent" : "text-ink-muted"
              )}
            >
              <item.icon size={18} strokeWidth={active ? 2.2 : 1.75} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};

// --- Processing View ---

const ProcessingView = () => {
  const steps = [
    "Reading conversation context",
    "Extracting scope and deliverables",
    "Identifying missing or unclear terms",
    "Drafting assumptions and commercial terms",
    "Formatting final document"
  ];
  const [currentStep, setCurrentStep] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentStep((prev) => (prev < steps.length - 1 ? prev + 1 : prev));
    }, 1100);
    return () => clearInterval(interval);
  }, [steps.length]);

  return (
    <div className="max-w-lg mx-auto py-16 sm:py-24">
      <div className="panel p-8 sm:p-10 space-y-8">
        <div className="flex items-center gap-3.5">
          <Loader2 className="w-5 h-5 text-accent animate-spin shrink-0" />
          <div>
            <h2 className="text-lg font-semibold text-ink">Drafting your document</h2>
            <p className="text-sm text-ink-secondary">This usually takes a few seconds.</p>
          </div>
        </div>

        <ol className="space-y-3.5 border-t border-border-subtle pt-6">
          {steps.map((step, idx) => {
            const done = idx < currentStep;
            const active = idx === currentStep;
            return (
              <li key={step} className="flex items-center gap-3 text-sm">
                <div className={cn(
                  "w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-xs font-medium transition-colors",
                  done ? "bg-emerald-700 text-white" : active ? "bg-accent text-white" : "bg-surface-muted text-ink-muted"
                )}>
                  {done ? <Check size={12} strokeWidth={2.5} /> : <span className="tabular-nums">{idx + 1}</span>}
                </div>
                <span className={cn(
                  "transition-colors",
                  active ? "text-ink font-medium" : done ? "text-ink-secondary" : "text-ink-muted"
                )}>
                  {step}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
};

// --- Sample Inputs ---

const SAMPLES = [
  {
    title: "WhatsApp client chat (Mixed Urdu)",
    mode: TransformationMode.FREELANCER,
    summary: "Logo + website brief with vague timeline and hosting question.",
    input: "Bhai logo ready hai? Dekho client ko kal dikhana hai. Colors bold rakho, blue aur silver use karna. 15k fix tha na? Usmein 2 modifications bhi hongi. Hosting ka bataya tha maine domain tumhari taraf se hai?"
  },
  {
    title: "SaaS dashboard request",
    mode: TransformationMode.FREELANCER,
    summary: "Ambiguous scope mentioning unlimited revisions and tight deadline.",
    input: "I need a dashboard. It should look like Airbnb but simpler. Include charts for sales, user growth, and maybe a map. Deadline is next Friday. Payment 50% upfront, rest on delivery. Revisions are unlimited right?"
  },
  {
    title: "Mobile app estimate notes",
    mode: TransformationMode.FREELANCER,
    summary: "E-commerce app requirements with Firebase, Stripe, and no budget.",
    input: "Mobile app for e-commerce. Auth using Firebase. Payment gateway: Stripe. Product list, single product view, cart. Push notifications also. Need it in 1 month. No budget yet, give me an estimate."
  }
];

// --- Workspace / Home Page ---

const HomePage = ({ user, customKey }: { user: User | null; customKey: string | null }) => {
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<TransformationMode>(TransformationMode.FREELANCER);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const runTransform = async (text: string, selectedMode: TransformationMode) => {
    setError(null);
    if (!text.trim()) {
      setError("Please paste a message or project notes before generating.");
      return;
    }
    if (text.trim().length < 3) {
      setError("Please enter at least 3 characters.");
      return;
    }
    if (text.length > 10000) {
      setError(`Input exceeds the 10,000 character limit (${text.length.toLocaleString()} entered).`);
      return;
    }

    setIsProcessing(true);
    try {
      const response = await transformChaos(text, selectedMode, 'english', customKey);
      const { data: result, detectedMode } = response;

      if (user) {
        addDoc(collection(db, 'transformations'), {
          userId: user.uid,
          input: text,
          mode: detectedMode,
          requestedMode: selectedMode,
          structuredOutput: result,
          timestamp: serverTimestamp()
        }).catch(err => console.warn("Background save failed", err));
      }

      navigate('/output', { state: { result, mode: detectedMode, input: text } });
    } catch (err: any) {
      console.error(err);
      const isQuota =
        err.message === 'QUOTA_EXCEEDED' ||
        err.message?.includes('429') ||
        err.message?.toLowerCase().includes('quota');

      if (isQuota) {
        setError("Daily analysis quota reached. Please try again later or add your own API key in Settings.");
      } else {
        setError(err.message || "Could not generate document. Please try again.");
      }
    } finally {
      setIsProcessing(false);
    }
  };

  if (isProcessing) return <ProcessingView />;

  return (
    <div className="space-y-16">
      {/* Focused Hero */}
      <section className="max-w-2xl space-y-4">
        <p className="text-sm font-medium text-accent">
          Prevent freelance disputes before they happen
        </p>
        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-ink leading-[1.1]">
          Turn client chats into clear agreements.
        </h1>
        <p className="text-base sm:text-lg text-ink-secondary leading-relaxed">
          Paste messy WhatsApp conversations or informal notes in English or Roman Urdu. Mukhtalif structures scope, exclusions, assumptions, and unclear points into a client-ready brief.
        </p>
      </section>

      {/* Main Composer Card */}
      <section className="panel overflow-hidden shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-border-subtle bg-surface-muted/60">
          <div className="flex items-center gap-1 p-0.5 bg-surface-muted border border-border-subtle rounded-md" role="tablist" aria-label="Document type">
            {[
              { value: TransformationMode.FREELANCER, label: 'Project Brief' },
              { value: TransformationMode.STUDENT, label: 'Study Plan' },
              { value: TransformationMode.AUTO, label: 'Auto-detect' },
            ].map((option) => (
              <button
                key={option.value}
                role="tab"
                aria-selected={mode === option.value}
                onClick={() => setMode(option.value)}
                className={cn(
                  "px-3 py-1.5 text-xs font-medium rounded transition-all whitespace-nowrap cursor-pointer",
                  mode === option.value
                    ? "bg-surface text-ink shadow-xs"
                    : "text-ink-secondary hover:text-ink"
                )}
              >
                {option.label}
              </button>
            ))}
          </div>

          <span className="text-xs text-ink-muted font-mono tabular-nums">
            {input.length.toLocaleString()} / 10,000
          </span>
        </div>

        <div className="p-5 sm:p-6">
          <textarea
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Paste a WhatsApp chat, client email, or rough project notes here..."
            rows={7}
            className="w-full bg-transparent text-[15px] sm:text-base text-ink placeholder:text-ink-muted/70 leading-relaxed resize-y focus:outline-none focus-visible:ring-0"
          />

          {error && (
            <div className="mt-4 flex items-start gap-2.5 p-3.5 rounded-md bg-red-50 border border-red-200 text-sm text-red-800">
              <AlertCircle size={16} className="text-red-700 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-t border-border-subtle bg-surface-muted/40">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                const sample = SAMPLES[0];
                setInput(sample.input);
                setMode(sample.mode);
                setError(null);
              }}
              className="btn-secondary"
            >
              Load sample chat
            </button>
            {input.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setInput('');
                  setError(null);
                }}
                className="text-sm text-ink-muted hover:text-ink transition-colors cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => runTransform(input, mode)}
            disabled={!input.trim() || isProcessing}
            className="btn-primary py-2.5 px-6"
          >
            Generate brief
            <ArrowRight size={16} />
          </button>
        </div>
      </section>

      {/* Try a sample immediately */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-sm font-semibold text-ink">Try an example</h2>
          <span className="text-xs text-ink-muted">Click any conversation to generate immediately</span>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          {SAMPLES.map((sample) => (
            <button
              key={sample.title}
              onClick={() => {
                setInput(sample.input);
                setMode(sample.mode);
                runTransform(sample.input, sample.mode);
              }}
              className="panel p-5 text-left hover:border-border-strong hover:bg-surface-muted/40 transition-all group cursor-pointer flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-ink group-hover:text-accent transition-colors">
                  {sample.title}
                </h3>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  {sample.summary}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent">
                Run example
                <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Before / After Example */}
      <section className="space-y-4 pt-6 border-t border-border-subtle">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-ink">From raw chat to structured brief</h2>
          <p className="text-sm text-ink-secondary">
            Every assumption, exclusion, and unclear requirement is surfaced before work begins.
          </p>
        </div>

        <div className="grid md:grid-cols-2 border border-border-subtle rounded-lg overflow-hidden bg-surface">
          <div className="p-6 sm:p-8 bg-surface-muted/70 border-b md:border-b-0 md:border-r border-border-subtle space-y-4">
            <div className="text-xs font-medium text-ink-muted">Input · WhatsApp conversation</div>
            <blockquote className="text-sm text-ink-secondary leading-relaxed italic">
              "Bhai website chahiye dark mode wali, logo bhi thora modern ho. 25k budget hai, kaam jaldi chahiye. Domain mera apna hai. Revisions kitni hongi?"
            </blockquote>
          </div>

          <div className="p-6 sm:p-8 space-y-4">
            <div className="text-xs font-medium text-accent">Output · Structured agreement</div>
            <dl className="space-y-3 text-sm">
              <div className="flex gap-3">
                <CheckCircle2 size={16} className="text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <dt className="font-medium text-ink inline">Scope: </dt>
                  <dd className="text-ink-secondary inline">Responsive website + custom vector logo</dd>
                </div>
              </div>
              <div className="flex gap-3">
                <CheckCircle2 size={16} className="text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <dt className="font-medium text-ink inline">Payment & Timeline: </dt>
                  <dd className="text-ink-secondary inline">50% upfront · 7 working days · PKR 25,000</dd>
                </div>
              </div>
              <div className="flex gap-3">
                <AlertTriangle size={16} className="text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <dt className="font-medium text-ink inline">Assumption: </dt>
                  <dd className="text-ink-secondary inline">Client provides domain credentials and copy</dd>
                </div>
              </div>
              <div className="flex gap-3">
                <AlertCircle size={16} className="text-red-700 shrink-0 mt-0.5" />
                <div>
                  <dt className="font-medium text-ink inline">Unclear point: </dt>
                  <dd className="text-ink-secondary inline">Revision cap and hosting owner not confirmed</dd>
                </div>
              </div>
            </dl>
          </div>
        </div>
      </section>
    </div>
  );
};

// --- Output Document Page ---

const OutputPage = ({ customKey }: { customKey: string | null }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const contentRef = useRef<HTMLDivElement>(null);
  const { result: initialResult, mode: initialMode, input } = location.state || {};

  const [result, setResult] = useState<any>(initialResult);
  const [mode, setMode] = useState<TransformationMode>(initialMode || TransformationMode.FREELANCER);
  const [language, setLanguage] = useState<'english' | 'roman_urdu'>('english');
  const [isTranslating, setIsTranslating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const referenceCode = useMemo(
    () => `MUK-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    [initialResult]
  );

  const formattedDate = useMemo(
    () => new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
    []
  );

  useEffect(() => {
    if (!initialResult) return;
    if (language === 'english' && result === initialResult) return;

    let isMounted = true;
    const reTranslate = async () => {
      setIsTranslating(true);
      setNotice(null);
      try {
        const { transformChaos } = await import('./lib/gemini');
        const response = await transformChaos(input, mode, language, customKey);
        if (isMounted) {
          setResult(response.data);
          setMode(response.detectedMode);
        }
      } catch (err: any) {
        console.error("Translation failed", err);
        const isQuota =
          err.message === 'QUOTA_EXCEEDED' ||
          err.message?.includes('429') ||
          err.message?.toLowerCase().includes('quota');
        if (isMounted) {
          setNotice(isQuota ? "Daily quota reached. Translation is temporarily unavailable." : `Translation failed: ${err.message}`);
          setLanguage(language === 'english' ? 'roman_urdu' : 'english');
        }
      } finally {
        if (isMounted) setIsTranslating(false);
      }
    };

    reTranslate();
    return () => { isMounted = false; };
  }, [language, input]);

  if (!result) {
    return (
      <div className="panel p-12 text-center space-y-4 max-w-md mx-auto">
        <FileText className="mx-auto text-ink-muted" size={28} strokeWidth={1.5} />
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-ink">No document to display</h2>
          <p className="text-sm text-ink-secondary">Generate a project brief from your notes to view and export it here.</p>
        </div>
        <button onClick={() => navigate('/')} className="btn-primary">
          Go to Workspace
        </button>
      </div>
    );
  }

  const exportAsPDF = () => {
    const doc = new jsPDF();
    const pageWidth = 210;
    const margin = 20;
    const contentWidth = pageWidth - margin * 2;

    const checkPageBreak = (neededHeight: number, currentY: number) => {
      if (currentY + neededHeight > 275) {
        doc.addPage();
        return 24;
      }
      return currentY;
    };

    // Executive navy header bar
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageWidth, 38, 'F');

    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.setTextColor(255, 255, 255);
    doc.text(mode === TransformationMode.FREELANCER ? "PROJECT SPECIFICATION BRIEF" : "ACADEMIC RECOVERY PLAN", margin, 18);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(203, 213, 225);
    doc.text(`Ref: ${referenceCode}   ·   Date: ${formattedDate}   ·   Generated by Mukhtalif`, margin, 26);

    if (result.confidence_score) {
      doc.setTextColor(255, 255, 255);
      doc.text(`Confidence: ${result.confidence_score}`, pageWidth - margin, 18, { align: 'right' });
    }

    let y = 52;
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    const titleLines = doc.splitTextToSize(result.title || "Untitled Document", contentWidth);
    doc.text(titleLines, margin, y);
    y += titleLines.length * 7 + 6;

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageWidth - margin, y);
    y += 10;

    const writeSection = (heading: string, lines: string[], color: [number, number, number] = [30, 58, 138]) => {
      y = checkPageBreak(18, y);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(color[0], color[1], color[2]);
      doc.text(heading.toUpperCase(), margin, y);
      y += 6;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(51, 65, 85);

      lines.forEach((rawLine) => {
        const wrapped = doc.splitTextToSize(rawLine, contentWidth - 4);
        y = checkPageBreak(wrapped.length * 5.2 + 3, y);
        doc.text(wrapped, margin, y);
        y += wrapped.length * 5.2 + 2.5;
      });
      y += 6;
    };

    if (mode === TransformationMode.FREELANCER) {
      if (result.summary) {
        writeSection("1. Executive Summary", [result.summary]);
      }
      if (result.scope?.length) {
        writeSection("2. Scope of Work", result.scope.map((s: string) => `•  ${s}`));
      }
      if (result.exclusions?.length) {
        writeSection("3. Explicit Exclusions", result.exclusions.map((s: string) => `•  ${s}`), [71, 85, 105]);
      }
      if (result.ambiguities?.length) {
        writeSection("4. Unclear Points to Confirm", result.ambiguities.map((s: string) => `•  ${s}`), [185, 28, 28]);
      }
      writeSection("5. Commercial Terms", [
        `Payment Terms: ${result.payment_terms || "To be confirmed"}`,
        `Revisions: ${result.revisions || "To be confirmed"}`,
        ...(result.deadlines ? [`Timeline: ${result.deadlines}`] : [])
      ]);
      if (result.assumptions?.length) {
        writeSection("6. Assumptions", result.assumptions.map((s: string) => `•  ${s}`), [180, 83, 9]);
      }
      if (result.risks?.length) {
        writeSection("7. Risk Considerations", result.risks.map((s: string) => `•  ${s}`), [71, 85, 105]);
      }
    } else {
      if (result.diagnosis) {
        writeSection("1. Diagnosis", [result.diagnosis]);
      }
      if (result.required_topics?.length) {
        writeSection("2. Core Topics", [result.required_topics.join(", ")]);
      }
      if (result.steps_to_complete?.length) {
        writeSection("3. Action Plan", result.steps_to_complete.map((s: string, i: number) => `${i + 1}.  ${s}`));
      }
      if (result.difficulty_risks?.length) {
        writeSection("4. Key Challenges", result.difficulty_risks.map((s: string) => `•  ${s}`), [185, 28, 28]);
      }
    }

    y = checkPageBreak(36, Math.max(y + 8, 240));
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, margin + 70, y);
    doc.line(pageWidth - margin - 60, y, pageWidth - margin, y);
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(mode === TransformationMode.FREELANCER ? "Client Approval / Signature" : "Student Acknowledgement", margin, y + 5);
    doc.text("Date", pageWidth - margin - 60, y + 5);

    doc.save(`Mukhtalif_${mode === TransformationMode.FREELANCER ? 'Brief' : 'StudyPlan'}_${Date.now()}.pdf`);
  };

  const exportAsImage = async () => {
    if (!contentRef.current) return;
    try {
      const dataUrl = await toPng(contentRef.current, {
        cacheBust: true,
        backgroundColor: '#FFFFFF',
      });
      const link = document.createElement('a');
      link.download = `Mukhtalif_Brief_${Date.now()}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Export error', err);
      setNotice("Could not export image. Please try PDF instead.");
    }
  };

  const handleCopyMessage = async () => {
    if (!result.client_message) return;
    try {
      await navigator.clipboard.writeText(result.client_message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setNotice("Unable to copy automatically. Please select and copy the message text.");
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
        >
          <ChevronLeft size={16} />
          New brief
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'english' | 'roman_urdu')}
            disabled={isTranslating}
            aria-label="Document language"
            className="bg-surface border border-border-strong rounded-md px-3 py-2 text-sm text-ink cursor-pointer disabled:opacity-50"
          >
            <option value="english">English</option>
            <option value="roman_urdu">Roman Urdu</option>
          </select>

          <button onClick={exportAsImage} className="btn-secondary">
            <ImageIcon size={15} />
            PNG
          </button>

          <button onClick={exportAsPDF} className="btn-primary">
            <Download size={15} />
            Download PDF
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-3 p-3.5 rounded-md bg-amber-50 border border-amber-200 text-sm text-amber-900">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="text-amber-700 hover:text-amber-900 cursor-pointer" aria-label="Dismiss notice">
            <X size={16} />
          </button>
        </div>
      )}

      {isTranslating ? (
        <div className="panel p-16 flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="w-5 h-5 text-accent animate-spin" />
          <p className="text-sm font-medium text-ink">Translating document...</p>
        </div>
      ) : (
        <>
          {/* Paper Legal Document Sheet */}
          <article ref={contentRef} className="panel bg-surface p-7 sm:p-12 shadow-sm space-y-10">
            <header className="space-y-4 pb-8 border-b border-border-subtle">
              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted font-medium">
                <span className="text-accent">
                  {mode === TransformationMode.FREELANCER ? 'Project Specification Brief' : 'Academic Recovery Plan'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formattedDate}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{referenceCode}</span>
                {result.confidence_score && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">Confidence: {result.confidence_score}</span>
                  </>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
                {result.title || "Project Specification"}
              </h1>
            </header>

            {mode === TransformationMode.FREELANCER ? (
              <div className="space-y-10">
                <section className="space-y-2.5">
                  <h2 className="text-sm font-semibold text-ink">1. Executive Summary</h2>
                  <p className="text-[15px] text-ink-secondary leading-relaxed">
                    {result.summary}
                  </p>
                </section>

                <div className="grid md:grid-cols-2 gap-8 pt-8 border-t border-border-subtle">
                  <section className="space-y-3.5">
                    <h2 className="text-sm font-semibold text-ink">2. Scope of Work</h2>
                    <ul className="space-y-2.5">
                      {result.scope?.map((item: string, i: number) => (
                        <li key={i} className="flex gap-2.5 text-sm text-ink-secondary leading-relaxed">
                          <CheckCircle2 size={16} className="text-emerald-700 shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </section>

                  <section className="space-y-3.5">
                    <h2 className="text-sm font-semibold text-ink">3. Explicit Exclusions</h2>
                    <ul className="space-y-2.5">
                      {result.exclusions?.map((item: string, i: number) => (
                        <li key={i} className="flex gap-2.5 text-sm text-ink-secondary leading-relaxed">
                          <X size={15} className="text-ink-muted shrink-0 mt-1" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>

                {result.ambiguities && result.ambiguities.length > 0 && (
                  <section className="p-5 sm:p-6 rounded-md bg-red-50/70 border border-red-200 space-y-3">
                    <div className="flex items-center gap-2">
                      <AlertCircle size={16} className="text-red-700 shrink-0" />
                      <h2 className="text-sm font-semibold text-red-900">
                        4. Unclear Points to Confirm Before Starting
                      </h2>
                    </div>
                    <ul className="space-y-2">
                      {result.ambiguities.map((item: string, i: number) => (
                        <li key={i} className="text-sm text-red-900/85 flex gap-2.5 leading-relaxed">
                          <span className="text-red-700 font-mono text-xs mt-0.5 tabular-nums">{i + 1}.</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                <section className="grid grid-cols-2 md:grid-cols-4 gap-6 py-7 border-y border-border-subtle">
                  <div className="space-y-1">
                    <div className="text-xs text-ink-muted">Payment Terms</div>
                    <div className="text-sm font-semibold text-ink tabular-nums">{result.payment_terms || "To be confirmed"}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs text-ink-muted">Revisions</div>
                    <div className="text-sm font-semibold text-ink">{result.revisions || "2 rounds default"}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs text-ink-muted">Timeline</div>
                    <div className="text-sm font-semibold text-ink tabular-nums">{result.deadlines || "To be confirmed"}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs text-ink-muted">Risk Assessment</div>
                    <div className={cn(
                      "text-sm font-semibold",
                      result.risks?.length > 2 ? "text-red-700" : "text-amber-700"
                    )}>
                      {result.risks?.length > 2 ? "High — review first" : "Moderate"}
                    </div>
                  </div>
                </section>

                <div className="grid md:grid-cols-2 gap-8">
                  <section className="space-y-3">
                    <h2 className="text-sm font-semibold text-ink">5. Contractual Assumptions</h2>
                    <ul className="space-y-2">
                      {result.assumptions?.map((item: string, i: number) => (
                        <li key={i} className="text-sm text-ink-secondary flex gap-2.5 leading-relaxed">
                          <span className="text-ink-muted shrink-0">·</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </section>

                  <section className="space-y-3">
                    <h2 className="text-sm font-semibold text-ink">6. Risk Considerations</h2>
                    <ul className="space-y-2">
                      {result.risks?.map((item: string, i: number) => (
                        <li key={i} className="text-sm text-ink-secondary flex gap-2.5 leading-relaxed">
                          <AlertTriangle size={15} className="text-amber-700 shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>

                {/* Signature Area */}
                <footer className="pt-12 border-t border-border-subtle space-y-10">
                  <div className="grid sm:grid-cols-2 gap-12">
                    <div className="space-y-2">
                      <div className="h-10 border-b border-border-strong" />
                      <div className="text-xs text-ink-muted">Client approval / signature</div>
                    </div>
                    <div className="space-y-2">
                      <div className="h-10 border-b border-border-strong" />
                      <div className="text-xs text-ink-muted">Date</div>
                    </div>
                  </div>
                  <p className="text-xs text-ink-muted">
                    Every assumption and ambiguity surfaced above is derived strictly from the submitted conversation context.
                  </p>
                </footer>
              </div>
            ) : (
              <div className="space-y-8">
                <section className="space-y-2">
                  <h2 className="text-sm font-semibold text-ink">1. Diagnosis</h2>
                  <p className="text-[15px] text-ink-secondary leading-relaxed">{result.diagnosis}</p>
                </section>

                <div className="grid md:grid-cols-2 gap-8 pt-6 border-t border-border-subtle">
                  <section className="space-y-3">
                    <h2 className="text-sm font-semibold text-ink">2. Core Topics</h2>
                    <p className="text-sm text-ink-secondary leading-relaxed">
                      {(result.required_topics || []).join(' · ')}
                    </p>
                  </section>
                  <section className="space-y-3">
                    <h2 className="text-sm font-semibold text-ink">3. Key Challenges</h2>
                    <ul className="space-y-2">
                      {result.difficulty_risks?.map((risk: string, i: number) => (
                        <li key={i} className="text-sm text-ink-secondary flex gap-2 leading-relaxed">
                          <AlertTriangle size={15} className="text-amber-700 shrink-0 mt-0.5" />
                          <span>{risk}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>

                <section className="space-y-3 pt-6 border-t border-border-subtle">
                  <h2 className="text-sm font-semibold text-ink">4. Action Plan</h2>
                  <ol className="space-y-3">
                    {result.steps_to_complete?.map((step: string, i: number) => (
                      <li key={i} className="flex gap-3.5 text-sm text-ink-secondary leading-relaxed pb-3 border-b border-border-subtle last:border-b-0">
                        <span className="font-mono text-xs text-accent font-medium mt-0.5 tabular-nums shrink-0">
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              </div>
            )}
          </article>

          {/* Ready-to-Send Client Follow-Up */}
          {mode === TransformationMode.FREELANCER && result.client_message && (
            <section className="panel p-6 sm:p-8 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-ink">Send to client</h2>
                  <p className="text-sm text-ink-secondary">
                    Copy this follow-up message and attach the downloaded PDF to confirm scope before starting work.
                  </p>
                </div>
                <MessageSquare size={18} className="text-ink-muted shrink-0 mt-0.5" />
              </div>

              <div className="p-4 sm:p-5 rounded-md bg-surface-muted border border-border-subtle text-sm text-ink leading-relaxed">
                {result.client_message}
              </div>

              <div className="flex flex-wrap gap-3">
                <button onClick={handleCopyMessage} className="btn-primary">
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  {copied ? 'Copied to clipboard' : 'Copy message'}
                </button>
                <button onClick={exportAsPDF} className="btn-secondary">
                  <Download size={15} />
                  Download PDF brief
                </button>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};

// --- Insights Panel ---

function AIInsightsModule({ history, customKey }: { history: any[]; customKey?: string | null }) {
  const [insights, setInsights] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasGenerated, setHasGenerated] = useState(false);

  const fetchInsights = async () => {
    if (history.length < 1) return;
    setLoading(true);
    setError(null);
    try {
      const { generateInsights } = await import('./lib/gemini');
      const responseText = await generateInsights(history, customKey);
      setInsights(responseText);
      setHasGenerated(true);
    } catch (err: any) {
      setError(err.message || 'Failed to generate summary.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (history.length >= 1 && !hasGenerated && !loading) {
      fetchInsights();
    }
  }, [history.length > 0]);

  if (history.length < 1) return null;

  return (
    <section className="panel p-6 space-y-2">
      <div className="flex items-center justify-between gap-4">
        <h3 className="text-sm font-semibold text-ink">Activity summary</h3>
        {hasGenerated && error !== 'QUOTA_EXCEEDED' && (
          <button
            onClick={fetchInsights}
            disabled={loading}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-accent transition-colors disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-ink-muted">Analyzing recent briefs...</p>
      ) : error ? (
        <p className="text-sm text-red-700 flex items-center gap-2">
          <AlertTriangle size={14} className="shrink-0" />
          {error === 'QUOTA_EXCEEDED' ? 'Daily summary quota reached. Try again later.' : error}
        </p>
      ) : (
        <p className="text-sm text-ink-secondary leading-relaxed">
          {insights || "Add more briefs to see usage patterns."}
        </p>
      )}
    </section>
  );
}

// --- History Page ---

const HistoryPage = ({ user, customKey }: { user: User | null; customKey: string | null }) => {
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | TransformationMode>('all');
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [sortBy, setSortBy] = useState<'date' | 'title' | 'length'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isExporting, setIsExporting] = useState(false);

  const navigate = useNavigate();
  const PAGE_SIZE = 12;

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (selectedIds.length > 0 || isExporting) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [selectedIds, isExporting]);

  const fetchHistory = async (isLoadMore = false) => {
    if (!user) {
      setHistory([]);
      setLoading(false);
      setLoadingMore(false);
      setHasMore(false);
      return;
    }

    if (isLoadMore) setLoadingMore(true);
    else {
      setLoading(true);
      setLastDoc(null);
    }

    try {
      let q = query(
        collection(db, 'transformations'),
        where('userId', '==', user.uid),
        orderBy('timestamp', 'desc'),
        limit(PAGE_SIZE)
      );

      if (isLoadMore && lastDoc) {
        q = query(
          collection(db, 'transformations'),
          where('userId', '==', user.uid),
          orderBy('timestamp', 'desc'),
          startAfter(lastDoc),
          limit(PAGE_SIZE)
        );
      }

      const snapshot = await getDocs(q);
      const newDocs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

      if (isLoadMore) setHistory(prev => [...prev, ...newDocs]);
      else setHistory(newDocs);

      const newLastDoc = snapshot.docs[snapshot.docs.length - 1];
      setLastDoc((newLastDoc as QueryDocumentSnapshot) || null);
      setHasMore(newDocs.length === PAGE_SIZE);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, [user]);

  const handleFirestoreError = (error: any, operationType: string, path: string | null) => {
    console.error('Firestore Error:', JSON.stringify({
      error: error instanceof Error ? error.message : String(error),
      userId: user?.uid,
      operationType,
      path
    }));
  };

  const handleDelete = async (id: string, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!id || !window.confirm("Delete this brief permanently?")) return;

    const previousHistory = [...history];
    const previousSelected = [...selectedIds];
    setHistory(prev => prev.filter(item => item.id !== id));
    setSelectedIds(prev => prev.filter(sid => sid !== id));

    try {
      await deleteDoc(doc(db, 'transformations', id));
    } catch (err: any) {
      handleFirestoreError(err, 'delete', `transformations/${id}`);
      setHistory(previousHistory);
      setSelectedIds(previousSelected);
      alert("Could not delete record. Please try again.");
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected records permanently?`)) return;

    const idsToDelete = [...selectedIds];
    const previousHistory = [...history];
    const previousSelected = [...selectedIds];

    setHistory(prev => prev.filter(item => !idsToDelete.includes(item.id)));
    setSelectedIds([]);

    try {
      const batch = writeBatch(db);
      idsToDelete.forEach(id => batch.delete(doc(db, 'transformations', id)));
      await batch.commit();
    } catch (err: any) {
      handleFirestoreError(err, 'bulk-delete', 'transformations');
      setHistory(previousHistory);
      setSelectedIds(previousSelected);
      alert("Failed to delete selected records.");
    }
  };

  const handleBulkExport = async () => {
    if (selectedIds.length === 0) return;
    setIsExporting(true);
    const selectedHistory = history.filter(h => selectedIds.includes(h.id));
    const zip = new JSZip();

    try {
      for (const h of selectedHistory) {
        const title = h.structuredOutput?.title || `brief_${h.id.slice(0, 6)}`;
        const safeTitle = title.replace(/[^a-z0-9]/gi, '_').toLowerCase();

        zip.file(`${safeTitle}.json`, JSON.stringify(h, null, 2));

        let txt = `MUKHTALIF - PROJECT BRIEF\n`;
        txt += `==========================\n\n`;
        txt += `TITLE: ${title}\n`;
        txt += `MODE: ${h.mode?.toUpperCase() || 'UNKNOWN'}\n`;
        txt += `TIMESTAMP: ${h.timestamp?.toDate ? h.timestamp.toDate().toISOString() : 'N/A'}\n\n`;
        txt += `--- ORIGINAL NOTES ---\n\n${h.input}\n\n`;
        txt += `--- STRUCTURED BRIEF ---\n\n`;

        if (h.mode === TransformationMode.FREELANCER) {
          txt += `EXECUTIVE SUMMARY: ${h.structuredOutput.summary}\n\n`;
          txt += `SCOPE:\n${(h.structuredOutput.scope || []).map((s: string) => ` - ${s}`).join('\n')}\n\n`;
          if (h.structuredOutput.exclusions) {
            txt += `EXCLUSIONS:\n${(h.structuredOutput.exclusions || []).map((ex: string) => ` - ${ex}`).join('\n')}\n\n`;
          }
          txt += `PAYMENT TERMS: ${h.structuredOutput.payment_terms}\n`;
          txt += `REVISIONS: ${h.structuredOutput.revisions}\n`;
        } else {
          txt += `DIAGNOSIS: ${h.structuredOutput.diagnosis}\n\n`;
          txt += `CORE TOPICS: ${(h.structuredOutput.required_topics || []).join(', ')}\n\n`;
          txt += `ACTION PLAN:\n${(h.structuredOutput.steps_to_complete || []).map((s: string, i: number) => ` ${i + 1}. ${s}`).join('\n')}\n`;
        }

        zip.file(`${safeTitle}_brief.txt`, txt);
      }

      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Mukhtalif_Export_${Date.now()}.zip`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 100);
    } catch (err) {
      console.error("Bulk export failed", err);
      alert("Export failed. Please check your connection.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleEditTitle = async (id: string, oldTitle: string, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const newTitle = window.prompt("Enter a new title for this brief:", oldTitle);
    if (newTitle === null || newTitle === oldTitle) return;
    const trimmed = newTitle.trim();
    if (!trimmed) return;

    const previousHistory = [...history];
    setHistory(prev => prev.map(item =>
      item.id === id ? { ...item, structuredOutput: { ...item.structuredOutput, title: trimmed } } : item
    ));

    try {
      await updateDoc(doc(db, 'transformations', id), { 'structuredOutput.title': trimmed });
    } catch (err: any) {
      handleFirestoreError(err, 'update-title', `transformations/${id}`);
      setHistory(previousHistory);
      alert("Failed to update title.");
    }
  };

  const filteredHistory = useMemo(() => {
    return history.filter(record => {
      const matchesSearch =
        record.input.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (record.structuredOutput?.title || '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesMode = filterMode === 'all' || record.mode === filterMode;

      let matchesDate = true;
      if (dateRange.start || dateRange.end) {
        const recordDate = record.timestamp?.toDate ? record.timestamp.toDate() : new Date();
        if (dateRange.start && recordDate < new Date(dateRange.start)) matchesDate = false;
        if (dateRange.end && recordDate > new Date(dateRange.end + 'T23:59:59')) matchesDate = false;
      }

      return matchesSearch && matchesMode && matchesDate;
    }).sort((a, b) => {
      let res = 0;
      if (sortBy === 'date') {
        const tA = a.timestamp?.toMillis ? a.timestamp.toMillis() : 0;
        const tB = b.timestamp?.toMillis ? b.timestamp.toMillis() : 0;
        res = tA - tB;
      } else if (sortBy === 'title') {
        res = (a.structuredOutput?.title || '').localeCompare(b.structuredOutput?.title || '');
      } else if (sortBy === 'length') {
        res = a.input.length - b.input.length;
      }
      return sortOrder === 'desc' ? -res : res;
    });
  }, [history, searchTerm, filterMode, dateRange, sortBy, sortOrder]);

  const toggleSelect = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedIds(prev => prev.includes(id) ? prev.filter(sid => sid !== id) : [...prev, id]);
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredHistory.length) setSelectedIds([]);
    else setSelectedIds(filteredHistory.map(h => h.id));
  };

  const hasFilters = !!(searchTerm || filterMode !== 'all' || dateRange.start || dateRange.end);

  return (
    <div className="space-y-8">
      <header className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">History</h1>
          <p className="text-sm text-ink-secondary">
            Saved project briefs and study plans.
          </p>
        </div>

        {user && (
          <button onClick={() => fetchHistory(false)} className="btn-secondary">
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        )}
      </header>

      {user && <AIInsightsModule history={history} customKey={customKey} />}

      {/* Filter Bar */}
      {user && (
        <section className="panel p-5 space-y-4">
          <div className="grid md:grid-cols-4 gap-3">
            <div className="md:col-span-2 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" size={15} />
              <input
                type="text"
                placeholder="Search title or notes..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="input-field pl-9"
              />
            </div>

            <select
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value as any)}
              aria-label="Filter by mode"
              className="input-field cursor-pointer"
            >
              <option value="all">All types</option>
              <option value={TransformationMode.FREELANCER}>Project briefs</option>
              <option value={TransformationMode.STUDENT}>Study plans</option>
            </select>

            <div className="flex gap-2">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                aria-label="Sort by"
                className="input-field flex-1 cursor-pointer"
              >
                <option value="date">Date</option>
                <option value="title">Title</option>
                <option value="length">Length</option>
              </select>
              <button
                onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                className="btn-secondary px-3"
                title={sortOrder === 'desc' ? 'Newest first' : 'Oldest first'}
              >
                <ArrowUpDown size={15} />
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-border-subtle flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
              <span>Date range:</span>
              <input
                type="date"
                value={dateRange.start}
                onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value }))}
                className="bg-surface border border-border-strong rounded px-2.5 py-1.5 text-xs text-ink"
              />
              <span>to</span>
              <input
                type="date"
                value={dateRange.end}
                onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value }))}
                className="bg-surface border border-border-strong rounded px-2.5 py-1.5 text-xs text-ink"
              />
              {hasFilters && (
                <button
                  onClick={() => {
                    setSearchTerm('');
                    setFilterMode('all');
                    setDateRange({ start: '', end: '' });
                  }}
                  className="ml-2 text-xs font-medium text-accent hover:underline cursor-pointer"
                >
                  Clear filters
                </button>
              )}
            </div>

            {filteredHistory.length > 0 && (
              <button
                onClick={toggleSelectAll}
                className="text-xs font-medium text-accent hover:underline cursor-pointer"
              >
                {selectedIds.length === filteredHistory.length ? 'Deselect all' : 'Select all'}
              </button>
            )}
          </div>
        </section>
      )}

      {/* Bulk Action Bar */}
      <AnimatePresence>
        {selectedIds.length > 0 && (
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-xl bg-ink text-white rounded-lg px-5 py-3.5 shadow-xl flex items-center justify-between gap-4"
          >
            <span className="text-sm font-medium tabular-nums">
              {selectedIds.length} selected
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={(e) => { e.stopPropagation(); handleBulkExport(); }}
                disabled={isExporting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/15 hover:bg-white/25 rounded text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Download size={13} />
                Export ZIP
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); handleBulkDelete(); }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 rounded text-xs font-medium transition-colors cursor-pointer"
              >
                <Trash2 size={13} />
                Delete
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); setSelectedIds([]); }}
                className="p-1.5 text-white/70 hover:text-white cursor-pointer"
                aria-label="Clear selection"
              >
                <X size={16} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* States */}
      {loading && history.length === 0 ? (
        <div className="grid md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="panel p-6 h-40 animate-pulse space-y-4">
              <div className="h-3 w-32 bg-surface-muted rounded" />
              <div className="h-5 w-3/4 bg-surface-muted rounded" />
              <div className="h-10 w-full bg-surface-muted rounded" />
            </div>
          ))}
        </div>
      ) : !user ? (
        <div className="panel p-12 text-center space-y-4">
          <History className="mx-auto text-ink-muted" size={28} strokeWidth={1.5} />
          <div className="space-y-1 max-w-sm mx-auto">
            <h3 className="text-base font-semibold text-ink">Sign in to view saved briefs</h3>
            <p className="text-sm text-ink-secondary">
              Guest briefs work right away. Sign in with Google to save, search, and export your history across devices.
            </p>
          </div>
          <button onClick={() => navigate('/settings')} className="btn-primary">
            Go to sign in
          </button>
        </div>
      ) : filteredHistory.length === 0 ? (
        <div className="panel p-12 text-center space-y-4">
          <FileText className="mx-auto text-ink-muted" size={28} strokeWidth={1.5} />
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-ink">No matching briefs</h3>
            <p className="text-sm text-ink-secondary">
              {hasFilters ? 'Try clearing your search or date filters.' : 'Create your first project brief from the Workspace.'}
            </p>
          </div>
          <button onClick={() => navigate('/')} className="btn-primary">
            Create brief
          </button>
        </div>
      ) : (
        <>
          <div className="grid md:grid-cols-2 gap-4">
            {filteredHistory.map((record) => {
              const selected = selectedIds.includes(record.id);
              const dateLabel = record.timestamp?.toDate
                ? record.timestamp.toDate().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                : 'Just now';

              return (
                <article
                  key={record.id}
                  onClick={(e) => {
                    if (selectedIds.length > 0) toggleSelect(record.id, e);
                    else navigate('/output', { state: { result: record.structuredOutput, mode: record.mode, input: record.input } });
                  }}
                  className={cn(
                    "panel p-5 sm:p-6 cursor-pointer transition-all group flex flex-col justify-between gap-4",
                    selected ? "border-accent bg-accent-soft/40" : "hover:border-border-strong"
                  )}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => toggleSelect(record.id, e)}
                          aria-label={selected ? 'Deselect brief' : 'Select brief'}
                          className={cn(
                            "w-4.5 h-4.5 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer",
                            selected ? "bg-accent border-accent text-white" : "border-border-strong bg-surface hover:border-accent"
                          )}
                        >
                          {selected && <Check size={11} strokeWidth={3} />}
                        </button>
                        <div className="text-xs text-ink-muted truncate">
                          <span className="capitalize">{record.mode === TransformationMode.FREELANCER ? 'Project Brief' : 'Study Plan'}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="tabular-nums">{dateLabel}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => handleEditTitle(record.id, record.structuredOutput?.title || 'Untitled', e)}
                          className="p-1.5 rounded text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
                          title="Rename"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDelete(record.id, e)}
                          className="p-1.5 rounded text-ink-muted hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <h3 className="text-base font-semibold text-ink group-hover:text-accent transition-colors leading-snug">
                        {record.structuredOutput?.title || "Untitled brief"}
                      </h3>
                      <p className="text-sm text-ink-secondary line-clamp-2 leading-relaxed">
                        {record.input || 'No original notes stored.'}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-border-subtle flex items-center justify-between text-xs text-ink-muted">
                    <span className="tabular-nums">{(record.input?.length || 0).toLocaleString()} chars</span>
                    <span className="inline-flex items-center gap-1 font-medium text-accent opacity-80 group-hover:opacity-100 transition-opacity">
                      Open
                      <ArrowRight size={12} />
                    </span>
                  </div>
                </article>
              );
            })}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-4">
              <button
                onClick={() => fetchHistory(true)}
                disabled={loadingMore}
                className="btn-secondary px-6"
              >
                {loadingMore && <Loader2 size={14} className="animate-spin" />}
                {loadingMore ? 'Loading...' : 'Load more'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

// --- Settings Page ---

const SettingsPage = ({ user, customKey, onKeyUpdate }: { user: User | null; customKey: string | null; onKeyUpdate: (key: string | null) => void }) => {
  const [prefs, setPrefs] = useState({
    defaultMode: 'freelancer',
    detailVelocity: 'maximum',
    persistence: true,
    audioFeed: false
  });
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (e: any) {
      console.error(e);
      if (e.code === 'auth/unauthorized-domain') {
        setAuthError(`This domain (${window.location.hostname}) is not authorized in Firebase Authentication. Add it under Authentication → Settings → Authorized domains.`);
      } else if (e.code === 'auth/popup-blocked') {
        setAuthError("Popup was blocked by your browser. Please allow popups for this site and try again.");
      } else if (e.code === 'auth/cancelled-popup-request' || e.code === 'auth/popup-closed-by-user') {
        setAuthError("Sign-in window was closed before completing.");
      } else if (e.code === 'auth/admin-restricted-operation' || e.code === 'auth/operation-not-allowed') {
        setAuthError("Sign-in is currently restricted in Firebase Authentication settings. Please enable Google Sign-In in the Firebase Console.");
      } else {
        setAuthError(e.message || "Sign-in failed. Please try again.");
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  return (
    <div className="space-y-10 max-w-4xl">
      <header className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">Settings</h1>
        <p className="text-sm text-ink-secondary">Manage your account, preferences, and API configuration.</p>
      </header>

      <div className="grid lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-2 space-y-8">
          {/* Account */}
          <section className="panel p-6 space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-ink">Account</h2>
              <p className="text-xs text-ink-secondary mt-0.5">Sign in to save and sync your briefs across devices.</p>
            </div>

            {user && !user.isAnonymous ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-border-subtle">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-full overflow-hidden border border-border-strong bg-surface-muted flex items-center justify-center text-sm font-semibold text-ink shrink-0">
                    {user.photoURL ? (
                      <img src={user.photoURL} alt={user.displayName || 'User'} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      user.displayName?.[0] || 'U'
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-ink truncate">{user.displayName}</div>
                    <div className="text-xs text-ink-secondary truncate">{user.email}</div>
                  </div>
                </div>
                <button onClick={() => signOut(auth)} className="btn-danger">
                  <LogOut size={14} />
                  Sign out
                </button>
              </div>
            ) : (
              <div className="pt-4 border-t border-border-subtle space-y-3">
                <button
                  onClick={handleGoogleLogin}
                  disabled={isLoggingIn}
                  className="btn-secondary w-full sm:w-auto px-5 py-2.5"
                >
                  {isLoggingIn ? <Loader2 size={15} className="animate-spin" /> : <GoogleIcon />}
                  {isLoggingIn ? 'Signing in...' : 'Continue with Google'}
                </button>
                {authError && (
                  <p className="text-xs text-red-700 leading-relaxed">{authError}</p>
                )}
              </div>
            )}
          </section>

          {/* Preferences */}
          <section className="panel divide-y divide-border-subtle">
            <div className="p-6">
              <h2 className="text-sm font-semibold text-ink">Preferences</h2>
            </div>

            <div className="p-6 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-ink">Default mode</div>
                <div className="text-xs text-ink-secondary">Starting format for new documents</div>
              </div>
              <select
                value={prefs.defaultMode}
                onChange={(e) => setPrefs(p => ({ ...p, defaultMode: e.target.value }))}
                className="input-field w-auto cursor-pointer"
              >
                <option value="freelancer">Project Brief</option>
                <option value="student">Study Plan</option>
                <option value="auto">Auto-detect</option>
              </select>
            </div>

            <div className="p-6 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-ink">Detail level</div>
                <div className="text-xs text-ink-secondary">Depth of generated clauses and risks</div>
              </div>
              <select
                value={prefs.detailVelocity}
                onChange={(e) => setPrefs(p => ({ ...p, detailVelocity: e.target.value }))}
                className="input-field w-auto cursor-pointer"
              >
                <option value="minimum">Concise</option>
                <option value="balanced">Balanced</option>
                <option value="maximum">Detailed</option>
              </select>
            </div>

            <div className="p-6 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-ink">Auto-save to history</div>
                <div className="text-xs text-ink-secondary">Save generated briefs when signed in</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.persistence}
                onClick={() => setPrefs(p => ({ ...p, persistence: !p.persistence }))}
                className={cn(
                  "w-10 h-6 rounded-full transition-colors relative shrink-0 cursor-pointer",
                  prefs.persistence ? "bg-accent" : "bg-slate-300"
                )}
              >
                <span className={cn(
                  "absolute top-1 w-4 h-4 rounded-full bg-white shadow-xs transition-transform",
                  prefs.persistence ? "translate-x-5" : "translate-x-1"
                )} />
              </button>
            </div>
          </section>

          {/* API Key */}
          <section className="panel p-6 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Gemini API Key Override</h2>
              <span className={cn(
                "text-xs font-medium",
                customKey ? "text-accent" : SYSTEM_KEY_ACTIVE ? "text-emerald-700" : "text-ink-muted"
              )}>
                {customKey ? 'Using custom browser key' : SYSTEM_KEY_ACTIVE ? 'Server key configured' : 'Using backend configuration'}
              </span>
            </div>

            <p className="text-xs text-ink-secondary leading-relaxed">
              Optional. Provide your own Gemini API key stored only in this browser if the server key is unavailable.
            </p>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showKey ? 'text' : 'password'}
                  placeholder="AIza..."
                  value={customKey || ''}
                  onChange={(e) => onKeyUpdate(e.target.value || null)}
                  className="input-field font-mono pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(prev => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                  aria-label={showKey ? 'Hide key' : 'Show key'}
                >
                  {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              {customKey && (
                <button onClick={() => onKeyUpdate(null)} className="btn-danger px-3">
                  Clear
                </button>
              )}
            </div>
          </section>
        </div>

        {/* Summary Column */}
        <aside className="panel p-6 space-y-4">
          <h3 className="text-sm font-semibold text-ink">Workspace info</h3>
          <dl className="space-y-3 text-xs border-t border-border-subtle pt-4">
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Model</dt>
              <dd className="font-mono text-ink">gemini-3-flash</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Storage</dt>
              <dd className="text-ink">Firestore</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-ink-muted">Account ID</dt>
              <dd className="font-mono text-ink truncate">
                {user ? `${user.uid.slice(0, 8)}…` : 'Guest'}
              </dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
};

// --- Admin Page ---

const AdminPage = ({ user }: { user: User | null }) => {
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    fetch('/api/admin/stats')
      .then(res => res.json())
      .then(data => setStats(data))
      .catch(err => console.error(err));
  }, []);

  const chartData = [
    { name: '04:00', load: 12 },
    { name: '08:00', load: 45 },
    { name: '12:00', load: 38 },
    { name: '16:00', load: 65 },
    { name: '20:00', load: 89 },
    { name: '00:00', load: 24 }
  ];

  const totalTasks = stats?.totalTransformations ?? '—';
  const activeUsers = stats?.activeUsers ?? '—';
  const freelancerCount = stats?.modeDistribution?.freelancer ?? 0;
  const studentCount = stats?.modeDistribution?.student ?? 0;
  const distTotal = freelancerCount + studentCount;
  const freelancerPct = distTotal > 0 ? Math.round((freelancerCount / distTotal) * 100) : 64;
  const studentPct = distTotal > 0 ? 100 - freelancerPct : 36;

  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">Analytics</h1>
        <p className="text-sm text-ink-secondary">Overview of generated briefs and platform activity.</p>
      </header>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Total briefs", value: totalTasks },
          { label: "Active users", value: activeUsers },
          { label: "Project brief share", value: `${freelancerPct}%` },
          { label: "Study plan share", value: `${studentPct}%` }
        ].map((item) => (
          <div key={item.label} className="panel p-5 space-y-1.5">
            <div className="text-xs text-ink-muted">{item.label}</div>
            <div className="text-2xl font-semibold text-ink tabular-nums">{item.value}</div>
          </div>
        ))}
      </div>

      <section className="panel p-6 space-y-5">
        <h2 className="text-sm font-semibold text-ink">Request volume</h2>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="accentArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#1E3A8A" stopOpacity={0.14} />
                  <stop offset="95%" stopColor="#1E3A8A" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 12 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 12 }} width={32} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #E2E8F0',
                  borderRadius: '6px',
                  fontSize: '12px',
                  color: '#0F172A'
                }}
              />
              <Area type="monotone" dataKey="load" stroke="#1E3A8A" fillOpacity={1} fill="url(#accentArea)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="grid md:grid-cols-2 gap-6">
        <section className="panel p-6 space-y-5">
          <h2 className="text-sm font-semibold text-ink">Document types</h2>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-ink-secondary">
                <span>Project briefs</span>
                <span className="font-mono tabular-nums text-ink">{freelancerPct}%</span>
              </div>
              <div className="w-full h-2 bg-surface-muted rounded-full overflow-hidden">
                <div className="h-full bg-accent rounded-full" style={{ width: `${freelancerPct}%` }} />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-ink-secondary">
                <span>Study plans</span>
                <span className="font-mono tabular-nums text-ink">{studentPct}%</span>
              </div>
              <div className="w-full h-2 bg-surface-muted rounded-full overflow-hidden">
                <div className="h-full bg-slate-500 rounded-full" style={{ width: `${studentPct}%` }} />
              </div>
            </div>
          </div>
        </section>

        <section className="panel p-6 space-y-4">
          <h2 className="text-sm font-semibold text-ink">Connected services</h2>
          <dl className="divide-y divide-border-subtle text-sm">
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-ink-secondary">Gemini API</dt>
              <dd className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <ShieldCheck size={14} /> Active
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-ink-secondary">Firestore</dt>
              <dd className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <ShieldCheck size={14} /> Connected
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-ink-secondary">Session</dt>
              <dd className="text-xs text-ink-muted">{user ? 'Authenticated' : 'Guest'}</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
};

// --- Error Boundary ---

class ErrorBoundary extends Component<any, any> {
  constructor(props: any) {
    super(props);
    // @ts-ignore
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }
  componentDidCatch(error: any, errorInfo: any) {
    console.error("Application Error:", error, errorInfo);
  }
  render() {
    // @ts-ignore
    const { hasError, error } = this.state as any;
    if (hasError) {
      return (
        <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
          <div className="panel p-8 max-w-md w-full space-y-5 text-center">
            <AlertCircle size={32} className="text-red-700 mx-auto" />
            <div className="space-y-1.5">
              <h1 className="text-lg font-semibold text-ink">Something went wrong</h1>
              <p className="text-sm text-ink-secondary">
                The application encountered an unexpected error while loading.
              </p>
            </div>
            {error?.message && (
              <pre className="p-3 bg-surface-muted border border-border-subtle rounded-md text-left text-xs font-mono text-ink-secondary overflow-auto">
                {error.message}
              </pre>
            )}
            <button onClick={() => window.location.reload()} className="btn-primary w-full">
              Reload application
            </button>
          </div>
        </div>
      );
    }
    // @ts-ignore
    return (this.props as any).children;
  }
}

// --- App Entry ---

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}

function MainApp() {
  const [initialized, setInitialized] = useState(false);
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [customGeminiKey, setCustomGeminiKey] = useState<string | null>(
    typeof window !== 'undefined' ? localStorage.getItem('MUKHTALIF_GEMINI_KEY') : null
  );

  const updateCustomKey = (key: string | null) => {
    if (key) localStorage.setItem('MUKHTALIF_GEMINI_KEY', key);
    else localStorage.removeItem('MUKHTALIF_GEMINI_KEY');
    setCustomGeminiKey(key);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (newUser) => {
      setUser(newUser);
      setInitialized(true);
    });
    return () => unsubscribe();
  }, []);

  if (!initialized) return null;

  return (
    <Router>
      <Layout user={user}>
        <Routes>
          <Route path="/" element={<HomePage user={user} customKey={customGeminiKey} />} />
          <Route path="/output" element={<OutputPage customKey={customGeminiKey} />} />
          <Route path="/history" element={<HistoryPage user={user} customKey={customGeminiKey} />} />
          <Route path="/settings" element={<SettingsPage user={user} customKey={customGeminiKey} onKeyUpdate={updateCustomKey} />} />
          <Route path="/admin" element={<AdminPage user={user} />} />
        </Routes>
      </Layout>
    </Router>
  );
}
