import React, { useState, useEffect, useRef, useMemo, Component } from 'react';
import { BrowserRouter as Router, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  FileText,
  History,
  Settings,
  ArrowRight,
  ChevronLeft,
  Download,
  Trash2,
  Search,
  ArrowUpDown,
  Check,
  RefreshCw,
  X,
  AlertCircle,
  Pencil,
  Copy,
  Eye,
  EyeOff,
  LogOut,
  SlidersHorizontal,
  ArrowUpRight,
  Minus,
  MessageCircle,
  Plus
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
const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

// --- Minimal Brand Marks ---

const BrandMark = ({ className = "w-6 h-6" }: { className?: string }) => (
  <svg viewBox="0 0 32 32" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect width="32" height="32" rx="7" fill="#0D0B08" />
    <path
      d="M9.5 21.5V10.5l6.5 5.5 6.5-5.5v11"
      stroke="#F8F4EE"
      strokeWidth="2.1"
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

// --- Application Shell ---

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
      <header className="sticky top-0 z-40 bg-canvas/90 backdrop-blur-md border-b border-border-subtle">
        <div className="max-w-4xl mx-auto px-5 sm:px-8 h-14 flex items-center justify-between gap-8">
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BrandMark className="w-[22px] h-[22px]" />
            <span className="font-display font-semibold text-[15px] tracking-[-0.02em] text-ink">
              Mukhtalif
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
            {navItems.map((item) => {
              const active = isActive(item.path);
              return (
                <button
                  key={item.path}
                  onClick={() => navigate(item.path)}
                  className={cn(
                    "relative h-14 flex items-center text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer",
                    active ? "text-ink" : "text-ink-muted hover:text-ink"
                  )}
                >
                  {item.label}
                  {active && (
                    <motion.span
                      layoutId="nav-underline"
                      transition={{ duration: 0.2, ease: EASE_OUT }}
                      className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-accent"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            {user && !user.isAnonymous ? (
              <button
                onClick={() => navigate('/settings')}
                className="flex items-center gap-2 py-1 pl-1 pr-2 rounded-full hover:bg-surface-muted transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <div className="w-6 h-6 rounded-full overflow-hidden border border-border-subtle bg-surface-muted flex items-center justify-center text-[11px] font-medium text-ink">
                  {user.photoURL ? (
                    <img src={user.photoURL} alt={user.displayName || 'Account'} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    user.displayName?.[0] || 'U'
                  )}
                </div>
                <span className="hidden sm:inline text-[13px] font-medium text-ink-secondary max-w-[110px] truncate">
                  {user.displayName?.split(' ')[0] || 'Account'}
                </span>
              </button>
            ) : (
              <button
                onClick={() => navigate('/settings')}
                className="text-[13px] font-medium text-ink-secondary hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16 pb-28 md:pb-20">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
        >
          {children}
        </motion.div>
      </main>

      <footer className="hidden md:block border-t border-border-subtle">
        <div className="max-w-4xl mx-auto px-8 py-6 flex items-center justify-between text-[12px] text-ink-muted">
          <span>Mukhtalif</span>
          <div className="flex items-center gap-5">
            <button onClick={() => navigate('/')} className="hover:text-ink transition-colors cursor-pointer">Workspace</button>
            <button onClick={() => navigate('/history')} className="hover:text-ink transition-colors cursor-pointer">History</button>
            <button onClick={() => navigate('/settings')} className="hover:text-ink transition-colors cursor-pointer">Settings</button>
          </div>
        </div>
      </footer>

      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-canvas/95 backdrop-blur-md border-t border-border-subtle z-50 h-14 px-4 grid grid-cols-3">
        {navItems.map((item) => {
          const active = isActive(item.path);
          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer",
                active ? "text-accent" : "text-ink-muted"
              )}
            >
              <item.icon size={17} strokeWidth={active ? 2 : 1.6} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};

// --- Minimal Progress State ---

const ProcessingView = () => {
  const steps = [
    "Reading conversation",
    "Extracting scope and deliverables",
    "Flagging ambiguities and risks",
    "Structuring terms and assumptions",
    "Finalizing document"
  ];
  const [currentStep, setCurrentStep] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentStep((prev) => (prev < steps.length - 1 ? prev + 1 : prev));
    }, 1050);
    return () => clearInterval(interval);
  }, [steps.length]);

  const progress = ((currentStep + 1) / steps.length) * 100;

  return (
    <div className="max-w-sm mx-auto py-24 space-y-8">
      <div className="space-y-3">
        <p className="text-[14px] font-medium text-ink">Drafting agreement</p>
        <div className="w-full h-[2px] bg-border-subtle rounded-full overflow-hidden">
          <motion.div
            className="h-full bg-ink"
            initial={{ width: '10%' }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.5, ease: EASE_OUT }}
          />
        </div>
      </div>

      <ul className="space-y-3">
        {steps.map((step, idx) => {
          const done = idx < currentStep;
          const active = idx === currentStep;
          return (
            <li
              key={step}
              className={cn(
                "flex items-center gap-3 text-[13px] transition-colors duration-200",
                active ? "text-ink font-medium" : done ? "text-ink-secondary" : "text-ink-muted/60"
              )}
            >
              <span className="w-4 flex items-center justify-center shrink-0">
                {done ? (
                  <Check size={13} strokeWidth={2} className="text-[#1F6A4A]" />
                ) : active ? (
                  <span className="w-1.5 h-1.5 rounded-full bg-ink" />
                ) : (
                  <Minus size={10} className="text-border-strong" />
                )}
              </span>
              <span>{step}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

// --- Samples ---

const SAMPLES = [
  {
    title: "WhatsApp client chat",
    meta: "Mixed Urdu · Logo & website",
    mode: TransformationMode.FREELANCER,
    input: "Bhai logo ready hai? Dekho client ko kal dikhana hai. Colors bold rakho, blue aur silver use karna. 15k fix tha na? Usmein 2 modifications bhi hongi. Hosting ka bataya tha maine domain tumhari taraf se hai?"
  },
  {
    title: "SaaS dashboard request",
    meta: "Ambiguous scope · Unlimited revisions",
    mode: TransformationMode.FREELANCER,
    input: "I need a dashboard. It should look like Airbnb but simpler. Include charts for sales, user growth, and maybe a map. Deadline is next Friday. Payment 50% upfront, rest on delivery. Revisions are unlimited right?"
  },
  {
    title: "Mobile app notes",
    meta: "E-commerce · Unconfirmed budget",
    mode: TransformationMode.FREELANCER,
    input: "Mobile app for e-commerce. Auth using Firebase. Payment gateway: Stripe. Product list, single product view, cart. Push notifications also. Need it in 1 month. No budget yet, give me an estimate."
  }
];

// --- Workspace Page ---

const HomePage = ({ user, customKey }: { user: User | null; customKey: string | null }) => {
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<TransformationMode>(TransformationMode.FREELANCER);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const MIN_INPUT_LENGTH = 10;
  const MAX_INPUT_LENGTH = 20000;
  const isOverLimit = input.length > MAX_INPUT_LENGTH;
  const isNearLimit = input.length > MAX_INPUT_LENGTH * 0.9 && !isOverLimit;

  const formatTransformError = (err: any): string => {
    const raw = String(err?.message || '');
    const lower = raw.toLowerCase();

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return "You appear to be offline. Check your internet connection and try again.";
    }
    if (raw === 'QUOTA_EXCEEDED' || lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
      return "API quota reached. Wait a moment or add your own Gemini key in Settings.";
    }
    if (lower.includes('api_key') || lower.includes('api key') || lower.includes('401') || lower.includes('403') || lower.includes('permission')) {
      return "API key is missing or invalid. Verify it in Settings or your deployment environment.";
    }
    if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('load failed')) {
      return "Could not reach the server. Please check your connection and try again.";
    }
    if (lower.includes('json') || lower.includes('unexpected token')) {
      return "Received an incomplete response. Please try generating again.";
    }
    return raw || "Could not generate document. Please try again.";
  };

  const runTransform = async (text: string, selectedMode: TransformationMode) => {
    setError(null);
    const trimmed = text.trim();
    if (!trimmed) {
      setError("Paste a client message or project notes before generating.");
      return;
    }
    if (trimmed.length < MIN_INPUT_LENGTH) {
      setError(`Add a bit more context (at least ${MIN_INPUT_LENGTH} characters; currently ${trimmed.length}).`);
      return;
    }
    if (text.length > MAX_INPUT_LENGTH) {
      setError(`Input exceeds the ${MAX_INPUT_LENGTH.toLocaleString()}-character limit by ${(text.length - MAX_INPUT_LENGTH).toLocaleString()} characters.`);
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError("You appear to be offline. Reconnect and try again.");
      return;
    }

    setIsProcessing(true);
    try {
      const response = await transformChaos(trimmed, selectedMode, 'english', customKey);
      const { data: result, detectedMode } = response;
      if (!result || typeof result !== 'object') {
        throw new Error("The server returned an empty document.");
      }

      let autoSave = true;
      try {
        const savedPrefs = localStorage.getItem('MUKHTALIF_PREFS');
        if (savedPrefs) {
          const parsed = JSON.parse(savedPrefs);
          if (typeof parsed.persistence === 'boolean') autoSave = parsed.persistence;
        }
      } catch {
        // Default to auto-save enabled if preferences cannot be read
      }

      if (user && autoSave) {
        addDoc(collection(db, 'transformations'), {
          userId: user.uid,
          input: trimmed,
          mode: detectedMode,
          requestedMode: selectedMode,
          structuredOutput: result,
          timestamp: serverTimestamp()
        }).catch(err => console.warn("Background save failed", err));
      }

      navigate('/output', { state: { result, mode: detectedMode, input: trimmed } });
    } catch (err: any) {
      console.error(err);
      setError(formatTransformError(err));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && input.trim() && !isOverLimit) {
      e.preventDefault();
      runTransform(input, mode);
    }
  };

  if (isProcessing) return <ProcessingView />;

  return (
    <div className="space-y-16 sm:space-y-20">
      {/* Quiet Editorial Hero */}
      <section className="max-w-xl space-y-3.5">
        <h1 className="text-[32px] sm:text-[42px] font-semibold tracking-[-0.03em] leading-[1.12] text-ink">
          Turn client chats into clear agreements.
        </h1>
        <p className="text-[15px] sm:text-[16px] text-ink-secondary leading-[1.6]">
          Paste informal WhatsApp messages or rough notes in English or Roman Urdu. Get structured scope, exclusions, assumptions, and flagged ambiguities before work begins.
        </p>
      </section>

      {/* Writing Sheet Composer */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-5" role="tablist" aria-label="Document type">
            {[
              { value: TransformationMode.FREELANCER, label: 'Project brief' },
              { value: TransformationMode.STUDENT, label: 'Study plan' },
              { value: TransformationMode.AUTO, label: 'Auto' },
            ].map((opt) => {
              const active = mode === opt.value;
              return (
                <button
                  key={opt.value}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMode(opt.value)}
                  className={cn(
                    "relative pb-2 text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap",
                    active ? "text-ink" : "text-ink-muted hover:text-ink-secondary"
                  )}
                >
                  {opt.label}
                  {active && (
                    <motion.span
                      layoutId="mode-tab-indicator"
                      transition={{ duration: 0.18, ease: EASE_OUT }}
                      className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-accent"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <span className={cn(
            "text-[12px] font-mono tabular-nums pb-2 transition-colors",
            isOverLimit ? "text-[#9E2A2B] font-medium" : isNearLimit ? "text-accent-hover" : "text-ink-muted"
          )}>
            {input.length.toLocaleString()} / {MAX_INPUT_LENGTH.toLocaleString()}
          </span>
        </div>

        <div className="sheet overflow-hidden">
          <textarea
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Paste a client conversation, email thread, or rough notes..."
            rows={7}
            className="w-full px-5 sm:px-6 pt-5 sm:pt-6 pb-4 bg-transparent text-[15px] text-ink placeholder:text-ink-muted/70 leading-[1.65] resize-y focus:outline-none focus-visible:ring-0"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-3.5 border-t border-border-subtle">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const s = SAMPLES[0];
                  setInput(s.input);
                  setMode(s.mode);
                  setError(null);
                }}
                className="btn-ghost"
              >
                Insert sample
              </button>
              {input.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setInput('');
                    setError(null);
                  }}
                  className="btn-ghost text-ink-muted"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden sm:inline text-[11px] font-mono text-ink-muted/80">
                ⌘↵
              </span>
              <button
                type="button"
                onClick={() => runTransform(input, mode)}
                disabled={!input.trim() || isProcessing || isOverLimit}
                className="btn-primary"
              >
                Generate
                <ArrowRight size={14} strokeWidth={2} />
              </button>
            </div>
          </div>
        </div>

        {(error || isOverLimit) && (
          <div role="alert" className="flex items-center gap-2 pt-1 text-[13px] text-[#9E2A2B]">
            <AlertCircle size={14} className="shrink-0" />
            <span>
              {error || `Input exceeds the ${MAX_INPUT_LENGTH.toLocaleString()}-character limit by ${(input.length - MAX_INPUT_LENGTH).toLocaleString()} characters.`}
            </span>
          </div>
        )}
      </section>

      {/* Ruled Examples List */}
      <section className="space-y-2">
        <div className="flex items-baseline justify-between pb-2">
          <h2 className="text-[13px] font-medium text-ink-muted">Examples</h2>
          <span className="text-[12px] text-ink-muted/80">Select to run immediately</span>
        </div>

        <div className="border-y border-border-subtle divide-y divide-border-subtle">
          {SAMPLES.map((sample) => (
            <button
              key={sample.title}
              onClick={() => {
                setInput(sample.input);
                setMode(sample.mode);
                runTransform(sample.input, sample.mode);
              }}
              className="w-full py-4 px-2 -mx-2 rounded-md flex items-center justify-between gap-6 text-left hover:bg-surface-hover transition-colors group cursor-pointer"
            >
              <div className="min-w-0 flex flex-col sm:flex-row sm:items-baseline sm:gap-3">
                <span className="text-[14px] font-medium text-ink whitespace-nowrap">
                  {sample.title}
                </span>
                <span className="text-[13px] text-ink-muted truncate">
                  {sample.meta}
                </span>
              </div>
              <ArrowUpRight
                size={15}
                className="text-ink-muted/50 group-hover:text-ink group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0"
              />
            </button>
          ))}
        </div>
      </section>

      {/* Open Editorial Comparison */}
      <section className="space-y-5">
        <h2 className="text-[13px] font-medium text-ink-muted">What changes</h2>

        <div className="grid md:grid-cols-2 md:divide-x divide-border-subtle border-t border-border-subtle pt-7 gap-8 md:gap-0">
          <div className="md:pr-10 space-y-3">
            <div className="text-[12px] text-ink-muted">Before · Informal message</div>
            <p className="text-[14px] text-ink-secondary leading-[1.7] italic">
              “Bhai website chahiye dark mode wali, logo bhi thora modern ho. 25k budget hai, kaam jaldi chahiye. Domain mera apna hai. Revisions kitni hongi?”
            </p>
          </div>

          <div className="md:pl-10 space-y-3">
            <div className="text-[12px] text-ink-muted">After · Structured brief</div>
            <dl className="space-y-2.5 text-[14px] leading-[1.55]">
              <div className="flex gap-3">
                <dt className="text-ink-muted w-24 shrink-0">Scope</dt>
                <dd className="text-ink">Responsive site and custom vector logo</dd>
              </div>
              <div className="flex gap-3">
                <dt className="text-ink-muted w-24 shrink-0">Terms</dt>
                <dd className="text-ink tabular-nums">50% upfront · PKR 25,000 · 7 days</dd>
              </div>
              <div className="flex gap-3">
                <dt className="text-accent-hover w-24 shrink-0">Assumption</dt>
                <dd className="text-ink-secondary">Client supplies domain and copy</dd>
              </div>
              <div className="flex gap-3">
                <dt className="text-[#9E2A2B] w-24 shrink-0">Unclear</dt>
                <dd className="text-ink-secondary">Revision limit and hosting owner</dd>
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
  const [isEditing, setIsEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const lastLanguageRef = useRef<'english' | 'roman_urdu'>('english');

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
    if (language === lastLanguageRef.current) return;

    let isMounted = true;
    const prevLang = lastLanguageRef.current;
    const reTranslate = async () => {
      setIsTranslating(true);
      setIsEditing(false);
      setNotice(null);
      try {
        const { transformChaos } = await import('./lib/gemini');
        const response = await transformChaos(input, mode, language, customKey);
        if (isMounted) {
          lastLanguageRef.current = language;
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
          lastLanguageRef.current = prevLang;
          setLanguage(prevLang);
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
      <div className="max-w-sm mx-auto py-24 text-center space-y-4">
        <p className="text-[14px] text-ink-secondary">No document to display yet.</p>
        <button onClick={() => navigate('/')} className="btn-primary">
          Back to workspace
        </button>
      </div>
    );
  }

  const updateField = (key: string, value: any) => {
    setResult((prev: any) => ({ ...prev, [key]: value }));
  };

  const updateListItem = (key: string, index: number, value: string) => {
    setResult((prev: any) => {
      const list = Array.isArray(prev?.[key]) ? [...prev[key]] : [];
      list[index] = value;
      return { ...prev, [key]: list };
    });
  };

  const addListItem = (key: string) => {
    setResult((prev: any) => {
      const list = Array.isArray(prev?.[key]) ? [...prev[key]] : [];
      list.push('');
      return { ...prev, [key]: list };
    });
  };

  const removeListItem = (key: string, index: number) => {
    setResult((prev: any) => {
      const list = Array.isArray(prev?.[key]) ? [...prev[key]] : [];
      list.splice(index, 1);
      return { ...prev, [key]: list };
    });
  };

  const escapeHtml = (value: string) =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const safeSlug = (result.title || 'Mukhtalif_Brief')
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'Mukhtalif_Brief';

  const exportAsMarkdown = () => {
    const lines: string[] = [];
    const docLabel = mode === TransformationMode.FREELANCER ? 'Project Brief' : 'Study Plan';
    lines.push(`# ${result.title || docLabel}`);
    lines.push('');
    lines.push(`**Type:** ${docLabel} | **Date:** ${formattedDate} | **Ref:** ${referenceCode}${result.confidence_score ? ` | **Confidence:** ${result.confidence_score}` : ''}`);
    lines.push('');

    if (mode === TransformationMode.FREELANCER) {
      if (result.summary) {
        lines.push('## 01 Executive Summary', '', result.summary, '');
      }
      if (result.scope?.length) {
        lines.push('## 02 Scope of Work', '', ...result.scope.filter(Boolean).map((s: string) => `- ${s}`), '');
      }
      if (result.exclusions?.length) {
        lines.push('## 03 Exclusions', '', ...result.exclusions.filter(Boolean).map((s: string) => `- ${s}`), '');
      }
      if (result.ambiguities?.length) {
        lines.push('## 04 Unclear Points to Confirm', '', ...result.ambiguities.filter(Boolean).map((s: string, i: number) => `${i + 1}. ${s}`), '');
      }
      lines.push(
        '## Commercial Terms',
        '',
        `- **Payment:** ${result.payment_terms || 'TBD'}`,
        `- **Revisions:** ${result.revisions || 'TBD'}`,
        `- **Timeline:** ${result.deadlines || 'TBD'}`,
        ''
      );
      if (result.assumptions?.length) {
        lines.push('## 05 Assumptions', '', ...result.assumptions.filter(Boolean).map((s: string) => `- ${s}`), '');
      }
      if (result.risks?.length) {
        lines.push('## 06 Risk Considerations', '', ...result.risks.filter(Boolean).map((s: string) => `- ${s}`), '');
      }
      if (result.client_message) {
        lines.push('## Client Follow-up Message', '', `> ${result.client_message.replace(/\n/g, '\n> ')}`, '');
      }
    } else {
      if (result.diagnosis) {
        lines.push('## 01 Diagnosis', '', result.diagnosis, '');
      }
      if (result.required_topics?.length) {
        lines.push('## 02 Core Topics', '', result.required_topics.filter(Boolean).join(' · '), '');
      }
      if (result.difficulty_risks?.length) {
        lines.push('## 03 Key Challenges', '', ...result.difficulty_risks.filter(Boolean).map((s: string) => `- ${s}`), '');
      }
      if (result.steps_to_complete?.length) {
        lines.push('## 04 Action Plan', '', ...result.steps_to_complete.filter(Boolean).map((s: string, i: number) => `${i + 1}. ${s}`), '');
      }
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeSlug}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportAsWord = () => {
    const docLabel = mode === TransformationMode.FREELANCER ? 'Project Brief' : 'Study Plan';
    const renderList = (items?: string[]) =>
      items?.filter(Boolean).length
        ? `<ul>${items.filter(Boolean).map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
        : '';
    const renderOrdered = (items?: string[]) =>
      items?.filter(Boolean).length
        ? `<ol>${items.filter(Boolean).map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ol>`
        : '';

    const bodyHtml = mode === TransformationMode.FREELANCER
      ? `
        ${result.summary ? `<h2>01 Executive Summary</h2><p>${escapeHtml(result.summary)}</p>` : ''}
        ${result.scope?.length ? `<h2>02 Scope of Work</h2>${renderList(result.scope)}` : ''}
        ${result.exclusions?.length ? `<h2>03 Exclusions</h2>${renderList(result.exclusions)}` : ''}
        ${result.ambiguities?.length ? `<h2 style="color:#9E2A2B;">04 Unclear Points to Confirm</h2>${renderOrdered(result.ambiguities)}` : ''}
        <h2>Commercial Terms</h2>
        <p><strong>Payment:</strong> ${escapeHtml(result.payment_terms || 'TBD')}<br/>
        <strong>Revisions:</strong> ${escapeHtml(result.revisions || 'TBD')}<br/>
        <strong>Timeline:</strong> ${escapeHtml(result.deadlines || 'TBD')}</p>
        ${result.assumptions?.length ? `<h2>05 Assumptions</h2>${renderList(result.assumptions)}` : ''}
        ${result.risks?.length ? `<h2>06 Risk Considerations</h2>${renderList(result.risks)}` : ''}
        ${result.client_message ? `<h2>Client Follow-up Message</h2><p>${escapeHtml(result.client_message)}</p>` : ''}
      `
      : `
        ${result.diagnosis ? `<h2>01 Diagnosis</h2><p>${escapeHtml(result.diagnosis)}</p>` : ''}
        ${result.required_topics?.length ? `<h2>02 Core Topics</h2><p>${escapeHtml(result.required_topics.filter(Boolean).join(' · '))}</p>` : ''}
        ${result.difficulty_risks?.length ? `<h2>03 Key Challenges</h2>${renderList(result.difficulty_risks)}` : ''}
        ${result.steps_to_complete?.length ? `<h2>04 Action Plan</h2>${renderOrdered(result.steps_to_complete)}` : ''}
      `;

    const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(result.title || docLabel)}</title>
<style>
  body { font-family: Georgia, serif; color: #0D0B08; line-height: 1.6; max-width: 700px; margin: 24px auto; }
  h1 { font-size: 22pt; margin-bottom: 6px; border-bottom: 1px solid #DDD6CB; padding-bottom: 8px; }
  h2 { font-size: 11pt; text-transform: uppercase; letter-spacing: 0.05em; color: #6B655D; margin-top: 20px; margin-bottom: 6px; }
  p, li { font-size: 10.5pt; color: #3F3A33; }
  .meta { font-size: 9pt; color: #6B655D; margin-bottom: 16px; }
</style>
</head>
<body>
  <div class="meta">${escapeHtml(docLabel)} · ${escapeHtml(formattedDate)} · ${escapeHtml(referenceCode)}${result.confidence_score ? ` · Confidence ${escapeHtml(result.confidence_score)}` : ''}</div>
  <h1>${escapeHtml(result.title || docLabel)}</h1>
  ${bodyHtml}
</body>
</html>`;

    const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeSlug}.doc`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportAsPDF = () => {
    const doc = new jsPDF();
    const pageWidth = 210;
    const margin = 22;
    const contentWidth = pageWidth - margin * 2;

    const checkPageBreak = (neededHeight: number, currentY: number) => {
      if (currentY + neededHeight > 274) {
        doc.addPage();
        return 24;
      }
      return currentY;
    };

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(107, 101, 93);
    doc.text(
      `${mode === TransformationMode.FREELANCER ? 'PROJECT BRIEF' : 'STUDY PLAN'}   ·   ${formattedDate.toUpperCase()}   ·   ${referenceCode}`,
      margin,
      20
    );
    if (result.confidence_score) {
      doc.text(`CONFIDENCE: ${result.confidence_score}`, pageWidth - margin, 20, { align: 'right' });
    }

    let y = 32;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.setTextColor(13, 11, 8);
    const titleLines = doc.splitTextToSize(result.title || "Untitled Document", contentWidth);
    doc.text(titleLines, margin, y);
    y += titleLines.length * 7.5 + 5;

    doc.setDrawColor(221, 214, 203);
    doc.line(margin, y, pageWidth - margin, y);
    y += 12;

    const writeSection = (index: string, heading: string, lines: string[], headingColor: [number, number, number] = [13, 11, 8]) => {
      y = checkPageBreak(18, y);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(headingColor[0], headingColor[1], headingColor[2]);
      doc.text(`${index}  ${heading}`, margin, y);
      y += 6.5;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(63, 58, 51);

      lines.forEach((rawLine) => {
        const wrapped = doc.splitTextToSize(rawLine, contentWidth);
        y = checkPageBreak(wrapped.length * 5.2 + 3, y);
        doc.text(wrapped, margin, y);
        y += wrapped.length * 5.2 + 2.2;
      });
      y += 7;
    };

    if (mode === TransformationMode.FREELANCER) {
      if (result.summary) writeSection("01", "Executive Summary", [result.summary]);
      if (result.scope?.length) writeSection("02", "Scope of Work", result.scope.filter(Boolean).map((s: string) => `–  ${s}`));
      if (result.exclusions?.length) writeSection("03", "Exclusions", result.exclusions.filter(Boolean).map((s: string) => `–  ${s}`));
      if (result.ambiguities?.length) writeSection("04", "Unclear Points to Confirm", result.ambiguities.filter(Boolean).map((s: string) => `–  ${s}`), [158, 42, 43]);
      writeSection("05", "Commercial Terms", [
        `Payment: ${result.payment_terms || "To be confirmed"}`,
        `Revisions: ${result.revisions || "To be confirmed"}`,
        ...(result.deadlines ? [`Timeline: ${result.deadlines}`] : [])
      ]);
      if (result.assumptions?.length) writeSection("06", "Assumptions", result.assumptions.filter(Boolean).map((s: string) => `–  ${s}`), [178, 130, 45]);
      if (result.risks?.length) writeSection("07", "Risk Considerations", result.risks.filter(Boolean).map((s: string) => `–  ${s}`));
    } else {
      if (result.diagnosis) writeSection("01", "Diagnosis", [result.diagnosis]);
      if (result.required_topics?.length) writeSection("02", "Core Topics", [result.required_topics.filter(Boolean).join(" · ")]);
      if (result.steps_to_complete?.length) writeSection("03", "Action Plan", result.steps_to_complete.filter(Boolean).map((s: string, i: number) => `${i + 1}.  ${s}`));
      if (result.difficulty_risks?.length) writeSection("04", "Key Challenges", result.difficulty_risks.filter(Boolean).map((s: string) => `–  ${s}`), [158, 42, 43]);
    }

    y = checkPageBreak(34, Math.max(y + 10, 242));
    doc.setDrawColor(199, 190, 176);
    doc.line(margin, y, margin + 68, y);
    doc.line(pageWidth - margin - 52, y, pageWidth - margin, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(107, 101, 93);
    doc.text(mode === TransformationMode.FREELANCER ? "Client signature" : "Acknowledgement", margin, y + 5);
    doc.text("Date", pageWidth - margin - 52, y + 5);

    doc.save(`${safeSlug}.pdf`);
  };

  const exportAsImage = async () => {
    if (!contentRef.current) return;
    if (isEditing) {
      setIsEditing(false);
      await new Promise(resolve => setTimeout(resolve, 60));
    }
    try {
      const dataUrl = await toPng(contentRef.current, {
        cacheBust: true,
        backgroundColor: '#FAF8F4',
      });
      const link = document.createElement('a');
      link.download = `${safeSlug}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Export error', err);
      setNotice("Image export failed. Please download the PDF instead.");
    }
  };

  const handleCopyMessage = async () => {
    const textToCopy = result.client_message || '';
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setNotice("Could not copy automatically.");
    }
  };

  const whatsappText = result.client_message
    ? result.client_message
    : `${result.title || 'Project Brief'}\n\n${result.summary || result.diagnosis || ''}`.trim();
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(whatsappText)}`;

  const renderEditableList = (
    key: string,
    items: string[] | undefined,
    bullet: string,
    bulletClass: string,
    textClass = "text-ink"
  ) => (
    <div className="space-y-2">
      <ul className="space-y-2">
        {(items || []).map((item: string, i: number) =>
          isEditing ? (
            <li key={i} className="flex items-start gap-2">
              <span className={cn("mt-2 shrink-0", bulletClass)}>{bullet}</span>
              <input
                type="text"
                value={item}
                onChange={(e) => updateListItem(key, i, e.target.value)}
                className="input-field py-1.5 text-[13.5px]"
              />
              <button
                type="button"
                onClick={() => removeListItem(key, i)}
                className="p-1.5 mt-0.5 text-ink-muted hover:text-[#9E2A2B] transition-colors cursor-pointer shrink-0"
                aria-label="Remove item"
              >
                <X size={13} />
              </button>
            </li>
          ) : (
            <li key={i} className={cn("flex gap-2.5 text-[14px] leading-[1.55]", textClass)}>
              <span className={cn("shrink-0", bulletClass)}>{bullet}</span>
              <span>{item}</span>
            </li>
          )
        )}
      </ul>
      {isEditing && (
        <button
          type="button"
          onClick={() => addListItem(key)}
          className="inline-flex items-center gap-1 text-[12px] font-medium text-accent-hover hover:text-ink transition-colors cursor-pointer pt-1"
        >
          <Plus size={12} />
          Add item
        </button>
      )}
    </div>
  );

  return (
    <div className="max-w-[700px] mx-auto space-y-10">
      {/* Minimal Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button onClick={() => navigate('/')} className="btn-ghost -ml-2">
          <ChevronLeft size={15} />
          Workspace
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsEditing(prev => !prev)}
            className={cn(
              "btn-secondary py-1.5",
              isEditing && "border-accent text-accent-hover bg-accent-soft/60"
            )}
          >
            {isEditing ? <Check size={13} /> : <Pencil size={13} />}
            {isEditing ? 'Done' : 'Edit'}
          </button>

          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'english' | 'roman_urdu')}
            disabled={isTranslating}
            aria-label="Document language"
            className="input-field w-auto py-1.5 text-[13px] cursor-pointer"
          >
            <option value="english">English</option>
            <option value="roman_urdu">Roman Urdu</option>
          </select>

          <button onClick={exportAsMarkdown} className="btn-secondary py-1.5" title="Download Markdown">
            MD
          </button>

          <button onClick={exportAsWord} className="btn-secondary py-1.5" title="Download Word document">
            DOC
          </button>

          <button onClick={exportAsImage} className="btn-secondary py-1.5" title="Download PNG image">
            PNG
          </button>

          <button onClick={exportAsPDF} className="btn-primary py-1.5" title="Download PDF">
            <Download size={13} />
            PDF
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-3 text-[13px] text-accent-hover pb-3 border-b border-border-subtle">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="hover:text-ink cursor-pointer" aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}

      {isTranslating ? (
        <div className="py-24 text-center space-y-2">
          <p className="text-[14px] font-medium text-ink">Translating document</p>
          <p className="text-[13px] text-ink-muted">Please wait a moment.</p>
        </div>
      ) : (
        <>
          <article ref={contentRef} className="sheet bg-surface px-7 sm:px-12 py-10 sm:py-14 space-y-11">
            <header className="space-y-3 pb-8 border-b border-border-subtle">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink-muted">
                <span>{mode === TransformationMode.FREELANCER ? 'Project brief' : 'Study plan'}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formattedDate}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{referenceCode}</span>
                {result.confidence_score && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums text-accent-hover font-medium">Confidence {result.confidence_score}</span>
                  </>
                )}
              </div>

              {isEditing ? (
                <input
                  type="text"
                  value={result.title || ''}
                  onChange={(e) => updateField('title', e.target.value)}
                  className="input-field text-[22px] sm:text-[26px] font-display font-semibold tracking-[-0.02em] py-2"
                  aria-label="Document title"
                />
              ) : (
                <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.025em] leading-[1.2] text-ink">
                  {result.title || "Project Specification"}
                </h1>
              )}
            </header>

            {mode === TransformationMode.FREELANCER ? (
              <div className="space-y-10">
                <section className="space-y-2.5">
                  <h2 className="text-[12px] font-medium text-ink-muted">
                    <span className="font-mono mr-2 tabular-nums text-accent-hover">01</span>Executive summary
                  </h2>
                  {isEditing ? (
                    <textarea
                      value={result.summary || ''}
                      onChange={(e) => updateField('summary', e.target.value)}
                      rows={3}
                      className="input-field text-[14.5px] leading-[1.65] resize-y"
                      aria-label="Executive summary"
                    />
                  ) : (
                    <p className="text-[15px] text-ink-secondary leading-[1.7]">
                      {result.summary}
                    </p>
                  )}
                </section>

                <div className="grid sm:grid-cols-2 gap-x-10 gap-y-8 pt-8 border-t border-border-subtle">
                  <section className="space-y-3">
                    <h2 className="text-[12px] font-medium text-ink-muted">
                      <span className="font-mono mr-2 tabular-nums text-accent-hover">02</span>Scope of work
                    </h2>
                    {renderEditableList('scope', result.scope, '–', 'text-[#1F6A4A]', 'text-ink')}
                  </section>

                  <section className="space-y-3">
                    <h2 className="text-[12px] font-medium text-ink-muted">
                      <span className="font-mono mr-2 tabular-nums text-accent-hover">03</span>Exclusions
                    </h2>
                    {renderEditableList('exclusions', result.exclusions, '–', 'text-ink-muted', 'text-ink-secondary')}
                  </section>
                </div>

                {(isEditing || (result.ambiguities && result.ambiguities.length > 0)) && (
                  <section className="pt-8 border-t border-border-subtle space-y-3">
                    <h2 className="text-[12px] font-medium text-[#9E2A2B]">
                      <span className="font-mono mr-2 tabular-nums">04</span>Unclear points to confirm
                    </h2>
                    <div className="rounded-lg bg-[#F7EEEE] p-5">
                      {renderEditableList('ambiguities', result.ambiguities, '–', 'text-[#9E2A2B]/80', 'text-[#5C1D1E]')}
                    </div>
                  </section>
                )}

                <section className="grid grid-cols-2 sm:grid-cols-4 gap-6 py-7 border-y border-border-subtle">
                  <div className="space-y-1">
                    <div className="text-[12px] text-ink-muted">Payment</div>
                    {isEditing ? (
                      <input
                        type="text"
                        value={result.payment_terms || ''}
                        onChange={(e) => updateField('payment_terms', e.target.value)}
                        className="input-field py-1.5 text-[13px]"
                        placeholder="TBD"
                      />
                    ) : (
                      <div className="text-[13.5px] font-medium text-ink leading-snug tabular-nums">{result.payment_terms || "TBD"}</div>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="text-[12px] text-ink-muted">Revisions</div>
                    {isEditing ? (
                      <input
                        type="text"
                        value={result.revisions || ''}
                        onChange={(e) => updateField('revisions', e.target.value)}
                        className="input-field py-1.5 text-[13px]"
                        placeholder="2 rounds"
                      />
                    ) : (
                      <div className="text-[13.5px] font-medium text-ink leading-snug">{result.revisions || "2 rounds"}</div>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="text-[12px] text-ink-muted">Timeline</div>
                    {isEditing ? (
                      <input
                        type="text"
                        value={result.deadlines || ''}
                        onChange={(e) => updateField('deadlines', e.target.value)}
                        className="input-field py-1.5 text-[13px]"
                        placeholder="TBD"
                      />
                    ) : (
                      <div className="text-[13.5px] font-medium text-ink leading-snug tabular-nums">{result.deadlines || "TBD"}</div>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="text-[12px] text-ink-muted">Risk level</div>
                    <div className={cn(
                      "text-[13.5px] font-medium leading-snug",
                      result.risks?.length > 2 ? "text-[#9E2A2B]" : "text-accent-hover"
                    )}>
                      {result.risks?.length > 2 ? "High" : "Moderate"}
                    </div>
                  </div>
                </section>

                <div className="grid sm:grid-cols-2 gap-x-10 gap-y-8">
                  <section className="space-y-3">
                    <h2 className="text-[12px] font-medium text-ink-muted">
                      <span className="font-mono mr-2 tabular-nums text-accent-hover">05</span>Assumptions
                    </h2>
                    {renderEditableList('assumptions', result.assumptions, '·', 'text-ink-muted', 'text-ink-secondary')}
                  </section>

                  <section className="space-y-3">
                    <h2 className="text-[12px] font-medium text-ink-muted">
                      <span className="font-mono mr-2 tabular-nums text-accent-hover">06</span>Risk considerations
                    </h2>
                    {renderEditableList('risks', result.risks, '·', 'text-accent-hover', 'text-ink-secondary')}
                  </section>
                </div>

                <footer className="pt-12 border-t border-border-subtle space-y-8">
                  <div className="grid sm:grid-cols-2 gap-12">
                    <div className="space-y-2">
                      <div className="h-9 border-b border-border-strong" />
                      <div className="text-[12px] text-ink-muted">Client signature</div>
                    </div>
                    <div className="space-y-2">
                      <div className="h-9 border-b border-border-strong" />
                      <div className="text-[12px] text-ink-muted">Date</div>
                    </div>
                  </div>
                  <p className="text-[12px] text-ink-muted/80">
                    Derived from the submitted conversation context with explicit assumptions and open questions.
                  </p>
                </footer>
              </div>
            ) : (
              <div className="space-y-9">
                <section className="space-y-2.5">
                  <h2 className="text-[12px] font-medium text-ink-muted">
                    <span className="font-mono mr-2 tabular-nums text-accent-hover">01</span>Diagnosis
                  </h2>
                  {isEditing ? (
                    <textarea
                      value={result.diagnosis || ''}
                      onChange={(e) => updateField('diagnosis', e.target.value)}
                      rows={3}
                      className="input-field text-[14.5px] leading-[1.65] resize-y"
                      aria-label="Diagnosis"
                    />
                  ) : (
                    <p className="text-[15px] text-ink-secondary leading-[1.7]">{result.diagnosis}</p>
                  )}
                </section>

                <div className="grid sm:grid-cols-2 gap-x-10 gap-y-8 pt-7 border-t border-border-subtle">
                  <section className="space-y-2.5">
                    <h2 className="text-[12px] font-medium text-ink-muted">
                      <span className="font-mono mr-2 tabular-nums text-accent-hover">02</span>Core topics
                    </h2>
                    {isEditing ? (
                      renderEditableList('required_topics', result.required_topics, '·', 'text-accent-hover', 'text-ink-secondary')
                    ) : (
                      <p className="text-[14px] text-ink-secondary leading-[1.6]">
                        {(result.required_topics || []).join(' · ')}
                      </p>
                    )}
                  </section>
                  <section className="space-y-2.5">
                    <h2 className="text-[12px] font-medium text-ink-muted">
                      <span className="font-mono mr-2 tabular-nums text-accent-hover">03</span>Key challenges
                    </h2>
                    {renderEditableList('difficulty_risks', result.difficulty_risks, '·', 'text-accent-hover', 'text-ink-secondary')}
                  </section>
                </div>

                <section className="space-y-3 pt-7 border-t border-border-subtle">
                  <h2 className="text-[12px] font-medium text-ink-muted">
                    <span className="font-mono mr-2 tabular-nums text-accent-hover">04</span>Action plan
                  </h2>
                  {isEditing ? (
                    renderEditableList('steps_to_complete', result.steps_to_complete, '–', 'text-accent-hover', 'text-ink-secondary')
                  ) : (
                    <ol className="divide-y divide-border-subtle">
                      {result.steps_to_complete?.map((step: string, i: number) => (
                        <li key={i} className="py-3 flex gap-4 text-[14px] text-ink-secondary leading-[1.6]">
                          <span className="font-mono text-[12px] text-accent-hover mt-0.5 tabular-nums shrink-0">
                            {String(i + 1).padStart(2, '0')}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              </div>
            )}
          </article>

          {/* Subtle Client Message Block */}
          {mode === TransformationMode.FREELANCER && (isEditing || result.client_message) && (
            <section className="space-y-4 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="text-[13px] font-medium text-ink">Client follow-up message</h2>
                <div className="flex items-center gap-4">
                  <button
                    onClick={handleCopyMessage}
                    className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                  >
                    {copied ? <Check size={14} className="text-[#1F6A4A]" /> : <Copy size={14} />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent-hover hover:text-ink transition-colors"
                  >
                    <MessageCircle size={14} />
                    WhatsApp
                  </a>
                </div>
              </div>

              {isEditing ? (
                <textarea
                  value={result.client_message || ''}
                  onChange={(e) => updateField('client_message', e.target.value)}
                  rows={4}
                  className="input-field bg-surface-muted/70 px-6 py-4 text-[14px] text-ink-secondary leading-[1.65] resize-y"
                  aria-label="Client follow-up message"
                />
              ) : (
                <div className="rounded-lg bg-surface-muted/80 px-6 py-5 text-[14px] text-ink-secondary leading-[1.65] whitespace-pre-line">
                  {result.client_message}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
};

// --- Insights Strip ---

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
    <div className="rounded-lg bg-surface-muted/70 px-5 py-4 space-y-1.5">
      <div className="flex items-center justify-between gap-4">
        <span className="text-[12px] font-medium text-ink-muted">Summary</span>
        {hasGenerated && error !== 'QUOTA_EXCEEDED' && (
          <button
            onClick={fetchInsights}
            disabled={loading}
            className="inline-flex items-center gap-1 text-[12px] text-ink-muted hover:text-ink transition-colors disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw size={11} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        )}
      </div>

      {loading ? (
        <p className="text-[13px] text-ink-muted">Summarizing your activity...</p>
      ) : error ? (
        <p className="text-[13px] text-[#9E2A2B]">
          {error === 'QUOTA_EXCEEDED' ? 'Daily summary quota reached.' : error}
        </p>
      ) : (
        <p className="text-[13.5px] text-ink-secondary leading-[1.6]">
          {insights || "Create more briefs to reveal usage patterns."}
        </p>
      )}
    </div>
  );
}

// --- History Page (Minimal Ruled List) ---

const HistoryPage = ({ user, customKey }: { user: User | null; customKey: string | null }) => {
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | TransformationMode>('all');
  const [showDates, setShowDates] = useState(false);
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
      alert("Could not delete record.");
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

        let txt = `MUKHTALIF - PROJECT BRIEF\n==========================\n\n`;
        txt += `TITLE: ${title}\nMODE: ${h.mode?.toUpperCase() || 'UNKNOWN'}\n`;
        txt += `TIMESTAMP: ${h.timestamp?.toDate ? h.timestamp.toDate().toISOString() : 'N/A'}\n\n`;
        txt += `--- ORIGINAL NOTES ---\n\n${h.input}\n\n--- STRUCTURED BRIEF ---\n\n`;

        if (h.mode === TransformationMode.FREELANCER) {
          txt += `SUMMARY: ${h.structuredOutput.summary}\n\n`;
          txt += `SCOPE:\n${(h.structuredOutput.scope || []).map((s: string) => ` - ${s}`).join('\n')}\n\n`;
          if (h.structuredOutput.exclusions) {
            txt += `EXCLUSIONS:\n${(h.structuredOutput.exclusions || []).map((ex: string) => ` - ${ex}`).join('\n')}\n\n`;
          }
          txt += `PAYMENT: ${h.structuredOutput.payment_terms}\nREVISIONS: ${h.structuredOutput.revisions}\n`;
        } else {
          txt += `DIAGNOSIS: ${h.structuredOutput.diagnosis}\n\n`;
          txt += `TOPICS: ${(h.structuredOutput.required_topics || []).join(', ')}\n\n`;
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
      alert("Export failed.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleEditTitle = async (id: string, oldTitle: string, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const newTitle = window.prompt("Rename brief:", oldTitle);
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
      alert("Failed to rename.");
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
          <h1 className="text-[28px] font-semibold tracking-[-0.025em] text-ink">History</h1>
          <p className="text-[14px] text-ink-secondary">Saved briefs and study plans.</p>
        </div>

        {user && (
          <button onClick={() => fetchHistory(false)} className="btn-ghost">
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Sync
          </button>
        )}
      </header>

      {user && <AIInsightsModule history={history} customKey={customKey} />}

      {user && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" size={14} />
              <input
                type="text"
                placeholder="Search briefs..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="input-field pl-9"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={filterMode}
                onChange={(e) => setFilterMode(e.target.value as any)}
                aria-label="Filter by type"
                className="input-field w-auto cursor-pointer"
              >
                <option value="all">All types</option>
                <option value={TransformationMode.FREELANCER}>Briefs</option>
                <option value={TransformationMode.STUDENT}>Study plans</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                aria-label="Sort by"
                className="input-field w-auto cursor-pointer"
              >
                <option value="date">Date</option>
                <option value="title">Title</option>
                <option value="length">Length</option>
              </select>

              <button
                onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                className="btn-secondary px-2.5"
                title={sortOrder === 'desc' ? 'Newest first' : 'Oldest first'}
              >
                <ArrowUpDown size={14} />
              </button>

              <button
                onClick={() => setShowDates(prev => !prev)}
                className={cn("btn-secondary px-2.5", showDates && "bg-surface-muted border-border-strong")}
                title="Filter by date"
              >
                <SlidersHorizontal size={14} />
              </button>
            </div>
          </div>

          <AnimatePresence>
            {showDates && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="flex flex-wrap items-center gap-2.5 text-[12px] text-ink-muted pt-1"
              >
                <span>From</span>
                <input
                  type="date"
                  value={dateRange.start}
                  onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value }))}
                  className="input-field w-auto py-1 text-[12px]"
                />
                <span>to</span>
                <input
                  type="date"
                  value={dateRange.end}
                  onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value }))}
                  className="input-field w-auto py-1 text-[12px]"
                />
                {hasFilters && (
                  <button
                    onClick={() => {
                      setSearchTerm('');
                      setFilterMode('all');
                      setDateRange({ start: '', end: '' });
                    }}
                    className="ml-1 text-[12px] text-ink underline underline-offset-2 cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Bulk Action Bar */}
      <AnimatePresence>
        {selectedIds.length > 0 && (
          <motion.div
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 16, opacity: 0 }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
            className="fixed bottom-18 md:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md bg-ink text-canvas rounded-lg px-4 py-2.5 shadow-lg flex items-center justify-between gap-4"
          >
            <span className="text-[13px] font-medium tabular-nums">
              {selectedIds.length} selected
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={(e) => { e.stopPropagation(); handleBulkExport(); }}
                disabled={isExporting}
                className="px-2.5 py-1.5 text-[12px] font-medium bg-canvas/15 hover:bg-canvas/25 rounded-md transition-colors disabled:opacity-50 cursor-pointer"
              >
                Export ZIP
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); handleBulkDelete(); }}
                className="px-2.5 py-1.5 text-[12px] font-medium bg-[#9E2A2B] hover:bg-[#872223] text-canvas rounded-md transition-colors cursor-pointer"
              >
                Delete
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); setSelectedIds([]); }}
                className="p-1 text-canvas/70 hover:text-canvas cursor-pointer"
                aria-label="Clear selection"
              >
                <X size={14} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* States */}
      {loading && history.length === 0 ? (
        <div className="border-y border-border-subtle divide-y divide-border-subtle">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="py-5 animate-pulse flex justify-between items-center gap-4">
              <div className="space-y-2 flex-1">
                <div className="h-4 w-1/2 bg-surface-muted rounded" />
                <div className="h-3 w-3/4 bg-surface-muted rounded" />
              </div>
              <div className="h-3 w-20 bg-surface-muted rounded" />
            </div>
          ))}
        </div>
      ) : !user ? (
        <div className="py-20 text-center space-y-4 border-t border-border-subtle">
          <div className="space-y-1 max-w-sm mx-auto">
            <h3 className="text-[15px] font-medium text-ink">Sign in to view history</h3>
            <p className="text-[13px] text-ink-secondary">
              You can generate briefs as a guest anytime. Sign in with Google to save and organize past documents.
            </p>
          </div>
          <button onClick={() => navigate('/settings')} className="btn-primary">
            Sign in
          </button>
        </div>
      ) : filteredHistory.length === 0 ? (
        <div className="py-20 text-center space-y-4 border-t border-border-subtle">
          <p className="text-[14px] text-ink-secondary">
            {hasFilters ? 'No briefs match these filters.' : 'No saved briefs yet.'}
          </p>
          <button onClick={() => hasFilters ? (setSearchTerm(''), setFilterMode('all'), setDateRange({ start: '', end: '' })) : navigate('/')} className="btn-secondary">
            {hasFilters ? 'Clear filters' : 'Create first brief'}
          </button>
        </div>
      ) : (
        <>
          <div>
            <div className="flex items-center justify-between pb-2.5 text-[12px] text-ink-muted">
              <button onClick={toggleSelectAll} className="hover:text-ink transition-colors cursor-pointer">
                {selectedIds.length === filteredHistory.length ? 'Deselect all' : 'Select all'}
              </button>
              <span className="tabular-nums">{filteredHistory.length} items</span>
            </div>

            <div className="border-y border-border-subtle divide-y divide-border-subtle">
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
                      "py-4 px-3 -mx-3 rounded-lg cursor-pointer transition-colors group flex items-start sm:items-center justify-between gap-4",
                      selected ? "bg-surface-muted" : "hover:bg-surface-hover"
                    )}
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={(e) => toggleSelect(record.id, e)}
                        aria-label={selected ? 'Deselect brief' : 'Select brief'}
                        className={cn(
                          "mt-1 w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors cursor-pointer",
                          selected ? "bg-accent border-accent text-canvas" : "border-border-strong bg-surface hover:border-accent"
                        )}
                      >
                        {selected && <Check size={10} strokeWidth={3} />}
                      </button>

                      <div className="min-w-0 space-y-0.5">
                        <h3 className="text-[14px] font-medium text-ink truncate">
                          {record.structuredOutput?.title || "Untitled brief"}
                        </h3>
                        <p className="text-[13px] text-ink-muted line-clamp-1">
                          {record.input || 'No original notes stored.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="hidden sm:flex items-center gap-2 text-[12px] text-ink-muted whitespace-nowrap">
                        <span>{record.mode === TransformationMode.FREELANCER ? 'Brief' : 'Study'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{dateLabel}</span>
                      </div>

                      <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={(e) => handleEditTitle(record.id, record.structuredOutput?.title || 'Untitled', e)}
                          className="p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
                          title="Rename"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDelete(record.id, e)}
                          className="p-1.5 rounded-md text-ink-muted hover:text-[#9E2A2B] hover:bg-red-50 transition-colors cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                onClick={() => fetchHistory(true)}
                disabled={loadingMore}
                className="btn-secondary"
              >
                {loadingMore ? 'Loading...' : 'Load more'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

// --- Settings Page (Editorial Ruled Layout) ---

const SettingsPage = ({ user, customKey, onKeyUpdate }: { user: User | null; customKey: string | null; onKeyUpdate: (key: string | null) => void }) => {
  const [prefs, setPrefs] = useState(() => {
    const defaults = {
      defaultMode: 'freelancer',
      detailVelocity: 'maximum',
      persistence: true
    };
    try {
      const saved = typeof window !== 'undefined' ? localStorage.getItem('MUKHTALIF_PREFS') : null;
      return saved ? { ...defaults, ...JSON.parse(saved) } : defaults;
    } catch {
      return defaults;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('MUKHTALIF_PREFS', JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [prefs]);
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
        setAuthError(`Domain (${window.location.hostname}) is not authorized in Firebase Authentication.`);
      } else if (e.code === 'auth/popup-blocked') {
        setAuthError("Popup was blocked. Please allow popups and try again.");
      } else if (e.code === 'auth/cancelled-popup-request' || e.code === 'auth/popup-closed-by-user') {
        setAuthError("Sign-in cancelled.");
      } else if (e.code === 'auth/admin-restricted-operation' || e.code === 'auth/operation-not-allowed') {
        setAuthError("Google Sign-In is restricted in Firebase settings. Enable it in the Firebase Console.");
      } else {
        setAuthError(e.message || "Sign-in failed.");
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  return (
    <div className="space-y-10 max-w-2xl">
      <header className="space-y-1">
        <h1 className="text-[28px] font-semibold tracking-[-0.025em] text-ink">Settings</h1>
        <p className="text-[14px] text-ink-secondary">Account, document defaults, and API key override.</p>
      </header>

      <div className="divide-y divide-border-subtle border-y border-border-subtle">
        {/* Account */}
        <section className="py-7 grid sm:grid-cols-3 gap-4 sm:gap-8 items-start">
          <div>
            <h2 className="text-[14px] font-medium text-ink">Account</h2>
            <p className="text-[12.5px] text-ink-muted mt-0.5 leading-relaxed">
              Sync briefs across devices.
            </p>
          </div>
          <div className="sm:col-span-2 space-y-3">
            {user && !user.isAnonymous ? (
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full overflow-hidden border border-border-subtle bg-surface-muted flex items-center justify-center text-[12px] font-medium text-ink shrink-0">
                    {user.photoURL ? (
                      <img src={user.photoURL} alt={user.displayName || 'User'} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      user.displayName?.[0] || 'U'
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-medium text-ink truncate">{user.displayName}</div>
                    <div className="text-[12px] text-ink-muted truncate">{user.email}</div>
                  </div>
                </div>
                <button onClick={() => signOut(auth)} className="btn-secondary text-[12px]">
                  <LogOut size={13} />
                  Sign out
                </button>
              </div>
            ) : (
              <>
                <button
                  onClick={handleGoogleLogin}
                  disabled={isLoggingIn}
                  className="btn-secondary"
                >
                  <GoogleIcon />
                  {isLoggingIn ? 'Signing in...' : 'Continue with Google'}
                </button>
                {authError && (
                  <p className="text-[12.5px] text-[#9E2A2B] leading-relaxed">{authError}</p>
                )}
              </>
            )}
          </div>
        </section>

        {/* Preferences */}
        <section className="py-7 grid sm:grid-cols-3 gap-4 sm:gap-8 items-start">
          <div>
            <h2 className="text-[14px] font-medium text-ink">Defaults</h2>
            <p className="text-[12.5px] text-ink-muted mt-0.5 leading-relaxed">
              Starting format for new documents.
            </p>
          </div>
          <div className="sm:col-span-2 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[13.5px] text-ink-secondary">Document mode</span>
              <select
                value={prefs.defaultMode}
                onChange={(e) => setPrefs(p => ({ ...p, defaultMode: e.target.value }))}
                className="input-field w-40 cursor-pointer"
              >
                <option value="freelancer">Project brief</option>
                <option value="student">Study plan</option>
                <option value="auto">Auto</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-[13.5px] text-ink-secondary">Output detail</span>
              <select
                value={prefs.detailVelocity}
                onChange={(e) => setPrefs(p => ({ ...p, detailVelocity: e.target.value }))}
                className="input-field w-40 cursor-pointer"
              >
                <option value="minimum">Concise</option>
                <option value="balanced">Balanced</option>
                <option value="maximum">Detailed</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-[13.5px] text-ink-secondary">Auto-save to history</span>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.persistence}
                onClick={() => setPrefs(p => ({ ...p, persistence: !p.persistence }))}
                className={cn(
                  "relative inline-flex items-center w-9 h-5 rounded-full transition-colors duration-150 shrink-0 cursor-pointer",
                  prefs.persistence ? "bg-ink" : "bg-border-strong"
                )}
              >
                <span className={cn(
                  "pointer-events-none absolute top-0.5 left-0 w-4 h-4 rounded-full bg-white shadow-xs transition-transform duration-150",
                  prefs.persistence ? "translate-x-[18px]" : "translate-x-0.5"
                )} />
              </button>
            </div>
          </div>
        </section>

        {/* API Key */}
        <section className="py-7 grid sm:grid-cols-3 gap-4 sm:gap-8 items-start">
          <div>
            <h2 className="text-[14px] font-medium text-ink">API key override</h2>
            <p className="text-[12.5px] text-ink-muted mt-0.5 leading-relaxed">
              Stored locally in your browser only.
            </p>
          </div>
          <div className="sm:col-span-2 space-y-2.5">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showKey ? 'text' : 'password'}
                  placeholder="AIza..."
                  value={customKey || ''}
                  onChange={(e) => onKeyUpdate(e.target.value || null)}
                  className="input-field font-mono pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(prev => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                  aria-label={showKey ? 'Hide key' : 'Show key'}
                >
                  {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
              {customKey && (
                <button onClick={() => onKeyUpdate(null)} className="btn-danger px-3">
                  Clear
                </button>
              )}
            </div>
            <p className="text-[12px] text-ink-muted">
              {customKey
                ? 'Using custom browser key.'
                : SYSTEM_KEY_ACTIVE
                ? 'Server key is active.'
                : 'Using backend environment configuration.'}
            </p>
          </div>
        </section>

        {/* System */}
        <section className="py-7 grid sm:grid-cols-3 gap-4 sm:gap-8 items-start">
          <div>
            <h2 className="text-[14px] font-medium text-ink">System</h2>
          </div>
          <dl className="sm:col-span-2 space-y-2 text-[13px]">
            <div className="flex justify-between">
              <dt className="text-ink-muted">Model</dt>
              <dd className="font-mono text-ink-secondary">gemini-3-flash</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-muted">Database</dt>
              <dd className="text-ink-secondary">Firestore</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-muted">Session ID</dt>
              <dd className="font-mono text-ink-secondary">
                {user ? `${user.uid.slice(0, 8)}…` : 'Guest'}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
};

// --- Admin / Analytics Page ---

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
    <div className="space-y-12">
      <header className="space-y-1">
        <h1 className="text-[28px] font-semibold tracking-[-0.025em] text-ink">Analytics</h1>
        <p className="text-[14px] text-ink-secondary">Brief volume and usage breakdown.</p>
      </header>

      <div className="grid grid-cols-2 md:grid-cols-4 border-y border-border-subtle divide-y md:divide-y-0 md:divide-x divide-border-subtle">
        {[
          { label: "Total briefs", value: totalTasks },
          { label: "Active users", value: activeUsers },
          { label: "Briefs share", value: `${freelancerPct}%` },
          { label: "Study share", value: `${studentPct}%` }
        ].map((item) => (
          <div key={item.label} className="py-5 md:px-6 first:md:pl-0 last:md:pr-0 space-y-1">
            <div className="text-[12px] text-ink-muted">{item.label}</div>
            <div className="text-[24px] font-semibold text-ink tabular-nums tracking-[-0.02em]">{item.value}</div>
          </div>
        ))}
      </div>

      <section className="space-y-4">
        <h2 className="text-[13px] font-medium text-ink-muted">Request volume</h2>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="amberArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#C8963A" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="#C8963A" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#DDD6CB" vertical={false} />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6B655D', fontSize: 11 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6B655D', fontSize: 11 }} width={30} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FAF8F4',
                  border: '1px solid #DDD6CB',
                  borderRadius: '8px',
                  fontSize: '12px',
                  color: '#0D0B08',
                  boxShadow: '0 2px 8px rgba(13,11,8,0.06)'
                }}
              />
              <Area type="monotone" dataKey="load" stroke="#C8963A" fillOpacity={1} fill="url(#amberArea)" strokeWidth={1.75} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="grid md:grid-cols-2 gap-10 border-t border-border-subtle pt-8">
        <section className="space-y-4">
          <h2 className="text-[13px] font-medium text-ink-muted">Document types</h2>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-[13px]">
                <span className="text-ink-secondary">Project briefs</span>
                <span className="font-mono tabular-nums text-ink">{freelancerPct}%</span>
              </div>
              <div className="w-full h-1.5 bg-surface-muted rounded-full overflow-hidden">
                <div className="h-full bg-accent rounded-full" style={{ width: `${freelancerPct}%` }} />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-[13px]">
                <span className="text-ink-secondary">Study plans</span>
                <span className="font-mono tabular-nums text-ink">{studentPct}%</span>
              </div>
              <div className="w-full h-1.5 bg-surface-muted rounded-full overflow-hidden">
                <div className="h-full bg-ink-muted/60 rounded-full" style={{ width: `${studentPct}%` }} />
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-[13px] font-medium text-ink-muted">Services</h2>
          <dl className="divide-y divide-border-subtle text-[13px]">
            <div className="py-2.5 flex justify-between">
              <dt className="text-ink-secondary">Gemini API</dt>
              <dd className="text-[#1F6A4A]">Active</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-ink-secondary">Firestore</dt>
              <dd className="text-[#1F6A4A]">Connected</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-ink-secondary">Session</dt>
              <dd className="text-ink-muted">{user ? 'Signed in' : 'Guest'}</dd>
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
          <div className="max-w-sm w-full space-y-5 text-center">
            <div className="space-y-1.5">
              <h1 className="text-[18px] font-semibold text-ink">Unable to load page</h1>
              <p className="text-[13.5px] text-ink-secondary">
                Something unexpected happened while rendering the app.
              </p>
            </div>
            {error?.message && (
              <pre className="p-3 bg-surface-muted rounded-lg text-left text-[12px] font-mono text-ink-secondary overflow-auto">
                {error.message}
              </pre>
            )}
            <button onClick={() => window.location.reload()} className="btn-primary">
              Reload page
            </button>
          </div>
        </div>
      );
    }
    // @ts-ignore
    return (this.props as any).children;
  }
}

// --- Entry ---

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
