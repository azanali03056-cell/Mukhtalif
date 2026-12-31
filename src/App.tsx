import React, { useState, useEffect, useRef, Component, ErrorInfo } from 'react';
import { BrowserRouter as Router, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Home, History, Settings, Zap, Briefcase, GraduationCap, ArrowRight, CheckCircle2, AlertTriangle, Clock, ChevronLeft, Download, Share2, Trash2, Filter, ArrowUpDown, Check, MoreVertical, RefreshCw, XCircle, ShieldAlert, Target, ClipboardCheck, Scale, MessageSquare, AlertCircle, Fingerprint, Lock } from 'lucide-react';
import { db, auth } from './lib/firebase';
import { onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signOut, User } from 'firebase/auth';
import { collection, query, where, orderBy, getDocs, addDoc, updateDoc, deleteDoc, doc, serverTimestamp, limit, startAfter, QueryDocumentSnapshot, writeBatch } from 'firebase/firestore';
import { transformChaos, TransformationMode } from './lib/gemini';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { jsPDF } from 'jspdf';
import { toPng } from 'html-to-image';
import JSZip from 'jszip';

import { GoogleGenAI } from "@google/genai";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

// Helper for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Components ---

const Logo = ({ className = "w-8 h-8", glow = false }: { className?: string, glow?: boolean }) => (
  <svg 
    viewBox="0 0 100 100" 
    className={cn(className, glow && "drop-shadow-[0_0_8px_rgba(0,229,255,0.8)]")} 
    fill="none" 
    xmlns="http://www.w3.org/2000/svg"
  >
    <motion.path 
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 2, ease: "easeInOut" }}
      d="M25 40L50 20L75 40V60L50 80L25 60V40Z" 
      stroke="#00e5ff" 
      strokeWidth="4" 
      strokeLinecap="round" 
      strokeLinejoin="round" 
    />
    <motion.path 
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 1, 0.5, 1] }}
      transition={{ delay: 1, duration: 2, repeat: Infinity, repeatType: "reverse" }}
      d="M40 50L50 43L60 50V57L50 64L40 57V50Z" 
      fill="#00e5ff" 
    />
    <path d="M50 20V80" stroke="#00e5ff" strokeWidth="1" strokeDasharray="2 4" opacity="0.2" />
    <path d="M25 50H75" stroke="#00e5ff" strokeWidth="1" strokeDasharray="2 4" opacity="0.2" />
  </svg>
);

const SplashScreen = ({ onComplete }: { onComplete: () => void }) => {
  useEffect(() => {
    const timer = setTimeout(onComplete, 2500);
    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <div className="fixed inset-0 bg-brand-dark flex flex-col items-center justify-center overflow-hidden z-[100]">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(0,229,255,0.1)_0%,transparent_50%)]" />
      <motion.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.2, ease: "circOut" }}
        className="relative flex flex-col items-center"
      >
        <Logo className="w-32 h-32 mb-8" glow />
        <h1 className="text-7xl font-black tracking-tighter text-white z-10 relative">
          MUKH<span className="text-brand-cyan">TALIF</span>
        </h1>
      </motion.div>
      <motion.p
        initial={{ opacity: 0, letterSpacing: '0.1em' }}
        animate={{ opacity: 1, letterSpacing: '0.5em' }}
        transition={{ delay: 0.8, duration: 1.5 }}
        className="mt-8 text-white/30 font-display uppercase text-[10px]"
      >
        DOCUMENT TRANSFORMATION ENGINE
      </motion.p>
    </div>
  );
};

// Helper for environment constants
const SYSTEM_KEY_ACTIVE = typeof process !== 'undefined' && process.env && !!process.env.GEMINI_API_KEY;

const Layout = ({ children, user }: { children: React.ReactNode, user: User | null }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const navItems = [
    { icon: Home, path: '/', label: 'HOME' },
    { icon: History, path: '/history', label: 'HISTORY' },
    { icon: Settings, path: '/settings', label: 'SETTINGS' },
  ];

  return (
    <div className="min-h-screen bg-brand-dark text-white selection:bg-brand-cyan/30">
      {/* Dynamic Background Elements */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none opacity-20">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-brand-cyan/20 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-brand-amber/10 rounded-full blur-[120px]" />
      </div>

      <div className="relative z-10 max-w-5xl mx-auto px-6 pt-8 pb-32">
        <header className="flex justify-between items-center mb-12 border-b border-white/5 pb-6">
          <div className="flex items-center gap-4 cursor-pointer group" onClick={() => navigate('/')}>
            <Logo className="w-10 h-10 transition-transform group-hover:scale-110" glow />
            <div className="flex flex-col">
              <div className="text-xl font-black tracking-tighter leading-none">MUKHTALIF <span className="text-[10px] text-brand-cyan/60 font-mono tracking-widest uppercase ml-1">v2.0</span></div>
              <div className="text-[8px] font-black uppercase tracking-[0.4em] text-white/20 mt-1">Zero-Dispute Architecture</div>
            </div>
          </div>
          <div className="flex items-center gap-8">
            <div className="hidden md:flex gap-8">
              {navItems.map((item) => (
                <button
                  key={item.path}
                  onClick={() => navigate(item.path)}
                  className={cn(
                    "text-[10px] font-bold uppercase tracking-[0.2em] transition-all hover:text-brand-cyan",
                    location.pathname === item.path ? "text-brand-cyan" : "text-white/40"
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
            
            {user && !user.isAnonymous && (
              <button 
                onClick={() => navigate('/settings')}
                className="flex items-center gap-3 pl-6 border-l border-white/10 group"
              >
                <div className="text-right hidden sm:block">
                  <div className="text-[10px] font-black uppercase tracking-widest group-hover:text-brand-cyan transition-colors">{user.displayName?.split(' ')[0]}</div>
                  <div className="text-[8px] text-white/20 uppercase tracking-tighter">Connected</div>
                </div>
                <div className="w-8 h-8 rounded-full border border-white/20 overflow-hidden group-hover:border-brand-cyan transition-all">
                  {user.photoURL ? (
                    <img src={user.photoURL} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="w-full h-full bg-brand-cyan/20 flex items-center justify-center text-[10px] font-black text-brand-cyan">
                      {user.displayName?.[0] || 'U'}
                    </div>
                  )}
                </div>
              </button>
            )}
          </div>
        </header>

        {children}
      </div>
      
      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-6 left-6 right-6 glass-card py-4 px-10 flex justify-between items-center rounded-2xl border border-white/10 z-50 shadow-2xl">
        {navItems.map((item) => (
          <button
            key={item.path}
            onClick={() => navigate(item.path)}
            className={cn(
              "flex flex-col items-center gap-1 transition-all duration-300",
              location.pathname === item.path ? "text-brand-cyan scale-110" : "text-white/40 hover:text-white/60"
            )}
          >
            <item.icon size={20} />
            <span className="text-[8px] uppercase tracking-wider font-bold">{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
};

const ProcessingView = ({ mode }: { mode: TransformationMode }) => {
  const steps = [
    "Analyzing linguistic chaos...",
    "Scanning for project ambiguities...",
    "Calibrating confidence metrics...",
    "Detecting hidden risk factors...",
    "Hardening contractual clauses...",
    "Finalizing Iron-Clad Brief..."
  ];
  const [currentStep, setCurrentStep] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentStep((prev) => (prev + 1) % steps.length);
    }, 1200);
    return () => clearInterval(interval);
  }, [steps.length]);

  return (
    <div className="flex flex-col items-center justify-center pt-20">
      <div className="relative w-40 h-40 mb-16">
        <motion.div
          animate={{ rotate: 360, scale: [1, 1.1, 1] }}
          transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          className="absolute inset-0 rounded-full border border-brand-cyan/20 blur-[2px]"
        />
        <motion.div
          animate={{ rotate: -360, scale: [1, 1.05, 1] }}
          transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
          className="absolute inset-4 rounded-full border border-brand-amber/10 blur-[1px]"
        />
        <motion.div
          animate={{ opacity: [0.3, 1, 0.3], scale: [0.9, 1.1, 0.9] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="absolute inset-8 rounded-full bg-brand-cyan/5 blur-xl"
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <Zap className="text-brand-cyan drop-shadow-[0_0_10px_rgba(0,229,255,0.5)]" size={48} />
        </div>
      </div>
      <div className="space-y-4 w-full px-8">
        {steps.map((step, idx) => (
          <motion.div
            key={step}
            initial={{ opacity: 0 }}
            animate={{ 
              opacity: idx === currentStep ? 1 : idx < currentStep ? 0.4 : 0.1,
              x: idx === currentStep ? 8 : 0
            }}
            className="flex items-center gap-4"
          >
            <div className={cn(
              "w-1 h-1 rounded-full",
              idx === currentStep ? "bg-brand-cyan cyan-glow scale-150" : idx < currentStep ? "bg-brand-cyan/40" : "bg-white/5"
            )} />
            <span className={cn(
              "text-[11px] uppercase tracking-[0.3em] font-medium",
              idx === currentStep ? "text-white" : "text-white/30"
            )}>
              {step}
            </span>
          </motion.div>
        ))}
      </div>
      <p className="mt-16 text-white/10 text-[9px] uppercase tracking-[0.4em] text-center max-w-[240px] leading-relaxed">
        Status: Organizing your data
      </p>
    </div>
  );
};

// --- Pages ---

const SAMPLES = [
  {
    title: "WHATSAPP CHAOS (PAKISTANI CLIENT)",
    mode: TransformationMode.FREELANCER,
    icon: MessageSquare,
    input: "Bhai logo ready hai? Dekho client ko kal dikhana hai. Colors bold rakho, blue aur silver use karna. 15k fix tha na? Usmein 2 modifications bhi hongi. Hosting ka bataya tha maine domain tumhari taraf se hai?"
  },
  {
    title: "AMBIGUOUS FEATURE REQUEST",
    mode: TransformationMode.FREELANCER,
    icon: Target,
    input: "I need a dashboard. It should look like Airbnb but simpler. Include charts for sales, user growth, and maybe a map. Deadline is next Friday. Payment 50% upfront, rest on delivery. Revisions are unlimited right?"
  },
  {
    title: "MESSY PROJECT NOTES",
    mode: TransformationMode.FREELANCER,
    icon: Zap,
    input: "Mobile app for e-commerce. Auth using Firebase. Payment gateway: Stripe. Product list, single product view, cart. Push notifications also. Need it in 1 month. No budget yet, give me an estimate."
  }
];

const HomePage = ({ user, customKey }: { user: User | null, customKey: string | null }) => {
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<TransformationMode>(TransformationMode.AUTO);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const handleTransform = async () => {
    setError(null);
    if (!input.trim()) {
      setError("Input required. Please enter some text.");
      return;
    }
    if (input.length < 3) {
      setError(`Input too short. Requires at least ${3 - input.length} more characters.`);
      return;
    }
    if (input.length > 10000) {
      setError(`Input too long. Maximum 10,000 characters allowed. Current: ${input.length}`);
      return;
    }

    setIsProcessing(true);
    try {
      const response = await transformChaos(input, mode, 'english', customKey);
      const { data: result, detectedMode } = response;
      
      // Save to Firebase in background (don't await)
      if (user) {
        addDoc(collection(db, 'transformations'), {
          userId: user.uid,
          input,
          mode: detectedMode,
          requestedMode: mode,
          structuredOutput: result,
          timestamp: serverTimestamp()
        }).catch(err => console.warn("Background save failed", err));
      }

      navigate('/output', { state: { result, mode: detectedMode, input } });
    } catch (error: any) {
      console.error(error);
      const isQuota = error.message === 'QUOTA_EXCEEDED' || 
                      error.message?.includes('429') || 
                      error.message?.toLowerCase().includes('quota');
                      
      if (isQuota) {
        setError("Daily analysis quota reached. Please try again in 24 hours or upgrade for unlimited transformations.");
      } else {
        setError(`Transformation failed: ${error.message || 'Unknown error'}`);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  if (isProcessing) return <ProcessingView mode={mode} />;

  return (
    <div className="space-y-16 max-w-4xl mx-auto">
      <header className="space-y-6 text-center md:text-left relative py-12 md:py-20">
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-3 px-4 py-2 bg-brand-cyan/5 border border-brand-cyan/20 w-fit rounded-full mx-auto md:mx-0 mb-4"
        >
          <div className="w-2 h-2 rounded-full bg-brand-cyan cyan-glow animate-pulse" />
          <span className="text-[10px] font-black tracking-[0.2em] text-brand-cyan uppercase">Prevent freelance disputes before they happen</span>
        </motion.div>
        
        <div className="space-y-4">
          <h2 className="text-7xl md:text-[8rem] font-black tracking-tighter leading-[0.8] italic uppercase">
            CHATS INTO <br />
            <span className="text-brand-cyan">CONTRACTS</span>.
          </h2>
          <p className="text-white/40 text-xl md:text-3xl max-w-2xl mx-auto md:mx-0 font-medium leading-tight">
            Turn messy WhatsApp fragments into <span className="text-white border-b-2 border-brand-cyan/40">iron-clad project briefs</span> in 60 seconds.
          </p>
          <div className="text-[11px] font-black uppercase tracking-[0.3em] text-brand-amber/60 mt-4 h-4">
            Built for freelancers tired of <span className="text-brand-amber">“yeh nahi chahiye tha”</span>.
          </div>
        </div>
      </header>

      {/* Proof of Intelligence: Transformation Matrix (Authority Version) */}
      <div className="grid md:grid-cols-2 gap-px bg-white/10 rounded-[2.5rem] overflow-hidden border border-white/10 mb-16 shadow-2xl relative group/matrix">
        <div className="absolute inset-0 bg-gradient-to-br from-brand-cyan/5 to-transparent pointer-events-none" />
        <div className="bg-brand-dark/40 p-10 space-y-6">
          <div className="flex items-center gap-3 text-[10px] font-black text-white/30 uppercase tracking-[0.2em]">
            <div className="w-1.5 h-1.5 rounded-full bg-white/20" />
            Source: WhatsApp Fragment
          </div>
          <div className="text-sm md:text-base font-medium text-white/40 italic leading-relaxed border-l border-white/10 pl-6">
            "Bhai website chahiye dark mode wali... logo bhi thora modern ho... 25k budget hai... kaam jaldi chahiye... domain mera apna hai. Revisions kitni hongi?"
          </div>
          <div className="pt-4 flex items-center gap-2 text-[9px] font-mono text-white/10 uppercase italic">
            Scanning for hidden entropy...
          </div>
        </div>
        <div className="bg-brand-cyan/[0.04] p-10 space-y-6 relative overflow-hidden backdrop-blur-sm">
          <div className="absolute top-0 right-0 p-6 opacity-10 group-hover/matrix:scale-110 transition-transform duration-700">
            <ShieldAlert size={120} className="text-brand-cyan" />
          </div>
          <div className="flex items-center gap-3 text-[10px] font-black text-brand-cyan uppercase tracking-[0.2em]">
            <div className="w-1.5 h-1.5 rounded-full bg-brand-cyan cyan-glow" />
            Synthesis: Decision-Grade Logic
          </div>
          <div className="grid gap-3">
            <div className="flex gap-3 text-[11px] font-bold text-white/90 animate-in fade-in slide-in-from-left duration-300">
              <CheckCircle2 size={14} className="text-brand-cyan shrink-0" />
              <span>Scope: Full React UI + Vector Logo</span>
            </div>
            <div className="flex gap-3 text-[11px] font-bold text-white/90 animate-in fade-in slide-in-from-left duration-300 delay-100">
              <CheckCircle2 size={14} className="text-brand-cyan shrink-0" />
              <span>Commercials: 50% Upfront • 7 Day Delivery</span>
            </div>
            <div className="flex gap-3 text-[11px] font-bold text-white/90 animate-in fade-in slide-in-from-left duration-300 delay-200">
              <Fingerprint size={14} className="text-brand-cyan shrink-0" />
              <span>Assumption: Client provides high-res assets</span>
            </div>
            <div className="flex gap-3 text-[11px] font-bold text-red-400 animate-in fade-in slide-in-from-left duration-300 delay-300">
              <AlertCircle size={14} className="text-red-400 shrink-0" />
              <span>Ambiguity: Revision limit needs explicit cap</span>
            </div>
          </div>
        </div>
      </div>

      {/* Authority Signaling */}
      <div className="flex items-center justify-center gap-12 text-[9px] font-black uppercase tracking-[0.4em] text-white/10 mb-12">
        <div className="flex items-center gap-2">
          <Target size={12} />
          Neural Integrity Checks Active
        </div>
        <div className="w-1 h-1 rounded-full bg-white/10" />
        <div className="flex items-center gap-2">
          <ShieldAlert size={12} />
          Dispute Avoidance Layer Enabled
        </div>
      </div>

      <div className="space-y-12 relative group max-w-4xl mx-auto">
        <div className="absolute -inset-8 bg-gradient-to-r from-brand-cyan/5 to-brand-amber/5 rounded-[4rem] blur-3xl opacity-50 pointer-events-none -z-10" />
        
        <div className="relative">
          <textarea
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Paste your messy WhatsApp chat or project notes here..."
            className={cn(
              "w-full h-80 md:h-[400px] bg-brand-dark/60 backdrop-blur-3xl border border-white/10 rounded-[2.5rem] p-8 md:p-12 text-xl md:text-3xl font-medium focus:outline-none transition-all placeholder:text-white/5 resize-none shadow-2xl leading-relaxed",
              error ? "border-red-500/50" : "focus:border-brand-cyan/20"
            )}
          />
          
          <div className="absolute top-8 right-8 md:right-12 flex items-center gap-3">
             {input.length > 0 ? (
               <div className="flex items-center gap-2 px-3 py-1 bg-brand-cyan/10 rounded-full animate-in fade-in zoom-in">
                 <div className="w-2 h-2 rounded-full bg-brand-cyan shadow-[0_0_8px_cyan] animate-pulse" />
                 <span className="text-[10px] font-black text-brand-cyan uppercase tracking-tighter">Analyzing...</span>
               </div>
             ) : (
               <div className="flex items-center gap-2 px-3 py-1 bg-white/5 rounded-full border border-white/10">
                 <Lock size={10} className="text-white/20" />
                 <span className="text-[10px] font-mono text-white/20 uppercase tracking-tighter">Ready for Input</span>
               </div>
             )}
          </div>

          <div className="absolute bottom-8 left-8 md:bottom-12 md:left-12 flex items-baseline gap-4">
            <div className="text-[10px] font-mono text-white/20 uppercase tracking-[0.4em]">
              Bytes: {input.length}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-6">
          <div className="flex flex-col sm:flex-row gap-4">
            <button
              onClick={handleTransform}
              disabled={!input.trim() || isProcessing}
              className="group relative z-10 flex-grow py-8 md:py-12 bg-white text-brand-dark rounded-[2.5rem] font-black uppercase tracking-[0.5em] text-sm md:text-lg flex items-center justify-center gap-6 active:scale-[0.98] transition-all disabled:opacity-30 disabled:active:scale-100 shadow-[0_20px_80px_rgba(255,255,255,0.15)] hover:shadow-[0_30px_100px_rgba(255,255,255,0.25)] hover:-translate-y-1"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-brand-cyan/0 via-brand-cyan/5 to-brand-cyan/0 opacity-0 group-hover:opacity-100 transition-opacity rounded-[2.5rem]" />
              {isProcessing ? 'SCANNING CHAOS...' : 'GENERATE CONTRACT'}
              <ArrowRight size={24} className="group-hover:translate-x-2 transition-transform" />
            </button>
            <button
              onClick={() => {
                const sample = SAMPLES[0];
                setInput(sample.input);
                setMode(sample.mode);
              }}
              className="group relative z-10 sm:w-1/3 py-8 md:py-12 bg-white/5 border border-white/10 text-white rounded-[2.5rem] font-black uppercase tracking-[0.3em] text-[10px] md:text-xs flex items-center justify-center gap-4 hover:bg-white/10 active:scale-[0.98] transition-all"
            >
              TRY DEMO CHAT
              <MessageSquare size={16} className="text-white/20 group-hover:text-brand-cyan transition-colors" />
            </button>
          </div>

          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between px-6">
              <h4 className="text-[10px] font-black uppercase tracking-[0.5em] text-white/20">ELIMINATION SIMULATOR (TAP TO CONVERT)</h4>
              <div className="h-px flex-grow mx-8 bg-white/5" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 place-items-center">
              {SAMPLES.slice(0, 2).map((sample) => (
                <button
                  key={sample.title}
                  onClick={async () => {
                    setInput(sample.input);
                    setMode(sample.mode);
                    setIsProcessing(true);
                    try {
                      const response = await transformChaos(sample.input, sample.mode, 'english', customKey);
                      navigate('/output', { state: { result: response.data, mode: response.detectedMode, input: sample.input } });
                    } catch (e) {
                      console.error(e);
                    } finally {
                      setIsProcessing(false);
                    }
                  }}
                  className="group relative w-full h-full flex items-center gap-6 p-6 rounded-[2.5rem] bg-white/[0.02] border border-white/5 hover:border-brand-cyan/30 hover:bg-brand-cyan/[0.04] transition-all text-left overflow-hidden"
                >
                  <div className="absolute inset-0 bg-gradient-to-br from-brand-cyan/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                  <div className="w-16 h-16 rounded-2xl bg-white/5 flex items-center justify-center shrink-0 group-hover:bg-brand-cyan/20 transition-all group-hover:rotate-6 shadow-lg">
                    <sample.icon size={26} className="text-white/20 group-hover:text-brand-cyan transition-colors" />
                  </div>
                  <div className="min-w-0 flex-grow relative z-10">
                    <div className="text-[12px] font-black uppercase tracking-widest text-white/40 group-hover:text-white transition-colors">{sample.title}</div>
                    <div className="text-[11px] text-white/20 truncate mt-1 leading-relaxed opacity-60">"{(sample.input as string).substring(0, 50)}..."</div>
                  </div>
                  <div className="shrink-0 w-10 h-10 rounded-full border border-white/5 flex items-center justify-center group-hover:border-brand-cyan/40 group-hover:text-brand-cyan transition-all">
                    <ArrowRight size={18} />
                  </div>
                </button>
              ))}
            </div>
            <div className="text-center pt-4">
               <p className="text-[10px] font-black uppercase tracking-[0.3em] text-white/10 animate-pulse">Ready to send to client • No login required for generation</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-8 pt-12 border-t border-white/5">
        <div className="flex gap-5">
           <div className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center border border-white/10 shrink-0">
             <CheckCircle2 className="text-white/20" size={20} />
           </div>
           <div className="space-y-1">
             <h4 className="text-xs font-bold uppercase tracking-widest">Smart Synthesis</h4>
             <p className="text-[10px] text-white/30 leading-relaxed uppercase tracking-wider">Resolves informal text into perfect professional documentation.</p>
           </div>
        </div>
        <div className="flex gap-5">
           <div className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center border border-white/10 shrink-0">
             <Zap className="text-white/20" size={20} />
           </div>
           <div className="space-y-1">
             <h4 className="text-xs font-bold uppercase tracking-widest">Smart Recognition</h4>
             <p className="text-[10px] text-white/30 leading-relaxed uppercase tracking-wider">Supports Roman Urdu, English, and mixed text natively.</p>
           </div>
        </div>
      </div>
    </div>
  );
};

const OutputPage = ({ customKey }: { customKey: string | null }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const contentRef = useRef<HTMLDivElement>(null);
  const { result: initialResult, mode: initialMode, input } = location.state || {};
  
  const [result, setResult] = useState<any>(initialResult);
  const [mode, setMode] = useState<TransformationMode>(initialMode);
  const [language, setLanguage] = useState<'english' | 'roman_urdu'>('english');
  const [isTranslating, setIsTranslating] = useState(false);
 
  useEffect(() => {
    if (!initialResult) return;
    
    // Skip if language hasn't changed or it's the initial render in english
    if (language === 'english' && result === initialResult) return;
 
    let isMounted = true;
    const reTranslate = async () => {
      setIsTranslating(true);
      try {
        const { transformChaos } = await import('./lib/gemini');
        const response = await transformChaos(input, mode, language, customKey);
        if (isMounted) {
          setResult(response.data);
          setMode(response.detectedMode);
        }
      } catch (err: any) {
        console.error("Translation failed", err);
        const isQuota = err.message === 'QUOTA_EXCEEDED' || 
                        err.message?.includes('429') || 
                        err.message?.toLowerCase().includes('quota');

        if (isQuota) {
          alert("Daily quota reached. Translation temporarily unavailable.");
        } else {
          alert(`Translation failed: ${err.message}`);
        }
        // Revert language if failed
        if (isMounted) setLanguage(language === 'english' ? 'roman_urdu' : 'english');
      } finally {
        if (isMounted) setIsTranslating(false);
      }
    };

    reTranslate();
    
    return () => { isMounted = false; };
  }, [language, input]); // intentional missing deps to avoid infinite loops

  if (!result) return <div className="text-center pt-20">No results found.</div>;

  const exportAsPDF = () => {
    const doc = new jsPDF();
    
    // Aesthetic Header
    doc.setFillColor(2, 2, 4);
    doc.rect(0, 0, 210, 45, 'F');
    
    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    
    if (mode === TransformationMode.FREELANCER) {
      doc.setTextColor(0, 229, 255);
      doc.text("IRON-CLAD PROJECT BRIEF", 20, 25);
    } else {
      doc.setTextColor(255, 184, 0); // brand-amber
      doc.text("RECOVERY ROADMAP PROTOCOL", 20, 25);
    }
    
    doc.setFontSize(9);
    doc.setTextColor(100, 100, 100);
    doc.text("GENERATED VIA MUKHTALIF AI • ZERO-DISPUTE ARCHITECTURE", 20, 32);
    
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    doc.text(`CONFIDENCE SCORE: ${result.confidence_score || 'N/A'}`, 150, 25);

    let y = 60;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(16);
    doc.text(result.title || "Untitled Document", 20, y);
    
    y += 15;
    doc.setFontSize(11);
    
    if (mode === TransformationMode.FREELANCER) {
      doc.setFont("helvetica", "bold");
      doc.text("1. EXECUTIVE SUMMARY", 20, y);
      y += 7;
      doc.setFont("helvetica", "normal");
      const summary = doc.splitTextToSize(result.summary || "", 170);
      doc.text(summary, 20, y);
      y += (summary.length * 6) + 10;

      doc.setFont("helvetica", "bold");
      doc.text("2. SCOPE OF ENGAGEMENT", 20, y);
      y += 7;
      doc.setFont("helvetica", "normal");
      (result.scope || []).forEach((item: string) => {
        doc.text(`• ${item}`, 25, y);
        y += 6;
      });
      y += 10;

      if (result.ambiguities && result.ambiguities.length > 0) {
        doc.setFont("helvetica", "bold");
        doc.setTextColor(200, 0, 0);
        doc.text("3. IDENTIFIED AMBIGUITIES (RISK FACTORS)", 20, y);
        y += 7;
        doc.setTextColor(0, 0, 0);
        doc.setFont("helvetica", "normal");
        result.ambiguities.forEach((item: string) => {
          doc.text(`[?] ${item}`, 25, y);
          y += 6;
        });
        y += 10;
      }

      doc.setFont("helvetica", "bold");
      doc.text("4. COMMERCIAL TERMS", 20, y);
      y += 7;
      doc.setFont("helvetica", "normal");
      doc.text(`Payment: ${result.payment_terms || "TBD"}`, 25, y);
      y += 6;
      doc.text(`Revisions: ${result.revisions || "TBD"}`, 25, y);
    } else {
      doc.setFont("helvetica", "bold");
      doc.text("1. ACADEMIC DIAGNOSIS", 20, y);
      y += 7;
      doc.setFont("helvetica", "normal");
      const diagnosis = doc.splitTextToSize(result.diagnosis || "", 170);
      doc.text(diagnosis, 20, y);
      y += (diagnosis.length * 6) + 10;

      doc.setFont("helvetica", "bold");
      doc.text("2. CORE TOPICS", 20, y);
      y += 7;
      doc.setFont("helvetica", "normal");
      const topics = (result.required_topics || []).join(", ");
      const topicsLines = doc.splitTextToSize(topics, 170);
      doc.text(topicsLines, 25, y);
      y += (topicsLines.length * 6) + 10;

      doc.setFont("helvetica", "bold");
      doc.text("3. ACTION PROTOCOL", 20, y);
      y += 7;
      doc.setFont("helvetica", "normal");
      (result.steps_to_complete || []).forEach((step: string, i: number) => {
        const stepText = doc.splitTextToSize(`${i + 1}. ${step}`, 165);
        doc.text(stepText, 25, y);
        y += (stepText.length * 6) + 4;
      });
    }
    
    // Bottom Section
    y = y > 240 ? y + 20 : 250;
    if (y > 270) {
      doc.addPage();
      y = 30;
    }
    doc.setDrawColor(200, 200, 200);
    doc.line(20, y, 90, y);
    doc.line(120, y, 190, y);
    doc.setFontSize(8);
    if (mode === TransformationMode.FREELANCER) {
      doc.text("AUTHORIZED CLIENT REPRESENTATIVE", 20, y + 5);
    } else {
      doc.text("STUDENT ACKNOWLEDGEMENT", 20, y + 5);
    }
    doc.text("DATE", 120, y + 5);

    doc.save(`Mukhtalif_${mode === TransformationMode.FREELANCER ? 'Contract' : 'Protocol'}_${Date.now()}.pdf`);
  };

  const exportAsImage = async () => {
    if (!contentRef.current) return;
    try {
      const dataUrl = await toPng(contentRef.current, { 
        cacheBust: true, 
        backgroundColor: '#020204',
        style: {
          padding: '40px',
        }
      });
      const link = document.createElement('a');
      link.download = `Mukhtalif_Roadmap_${Date.now()}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Export error', err);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-12 pb-24">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <button 
          onClick={() => navigate('/')}
          className="flex items-center gap-2 text-white/40 hover:text-brand-cyan transition-colors text-xs font-bold uppercase tracking-widest"
        >
          <ChevronLeft size={14} />
          New Generation
        </button>

        <div className="flex items-center gap-3">
          <label className="text-[10px] font-black text-white/40 uppercase tracking-widest">Language</label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'english' | 'roman_urdu')}
            disabled={isTranslating}
            className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-xs focus:outline-none focus:border-brand-cyan/40 transition-all cursor-pointer text-white [&>option]:bg-brand-dark [&>option]:text-white disabled:opacity-50"
          >
            <option value="english">English</option>
            <option value="roman_urdu">Roman Urdu</option>
          </select>
        </div>
      </div>

      {isTranslating ? (
        <div className="py-20 text-center text-brand-cyan animate-pulse">
          <p className="text-sm font-black tracking-widest uppercase">Translating Content...</p>
        </div>
      ) : (
        <>
          <div ref={contentRef} className="space-y-10 bg-brand-dark p-2 animate-in fade-in duration-500">
            <header className="space-y-6">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2 px-3 py-1 bg-brand-cyan/10 text-brand-cyan text-[10px] font-bold uppercase tracking-widest rounded-full w-fit">
                  <ShieldAlert size={10} />
                  Iron-Clad Output
                </div>
                {result.confidence_score && (
                  <div className="flex items-center gap-2 px-3 py-1 bg-white/5 text-white/60 text-[10px] font-bold uppercase tracking-widest rounded-full w-fit border border-white/10">
                    <Target size={10} className="text-brand-cyan" />
                    Confidence: {result.confidence_score}
                  </div>
                )}
                <div className="flex items-center gap-2 px-3 py-1 bg-brand-amber/10 text-brand-amber text-[10px] font-bold uppercase tracking-widest rounded-full w-fit border border-brand-amber/20">
                  <ShieldAlert size={10} />
                  Decision-Grade Audit Active
                </div>
              </div>
              <div className="space-y-2">
                <h2 className="text-4xl md:text-5xl font-black tracking-tighter leading-tight">
                  {result.title || "Project Specification"}
                </h2>
                <p className="text-[10px] font-mono text-white/20 uppercase tracking-[0.4em]">Ref: MUKHTALIF-ID-{Math.random().toString(36).substr(2, 9).toUpperCase()}</p>
              </div>
              <div className="h-0.5 w-full bg-gradient-to-r from-brand-cyan/40 via-brand-cyan/5 to-transparent" />
            </header>

            <div className="space-y-12">
              {mode === TransformationMode.FREELANCER ? (
                <>
                  <section className="space-y-3">
                    <h3 className="text-[10px] font-bold uppercase tracking-[0.3em] text-white/30">I. Executive Summary</h3>
                    <p className="text-sm md:text-base text-white/80 leading-relaxed border-l-2 border-brand-cyan/40 pl-6 italic">
                      {result.summary}
                    </p>
                  </section>

                  <div className="grid md:grid-cols-2 gap-12">
                    <section className="space-y-5">
                      <h3 className="text-[10px] font-bold uppercase tracking-[0.3em] text-brand-cyan bg-brand-cyan/5 w-fit px-2 py-1 rounded">II. Scope of Service</h3>
                      <div className="space-y-4">
                        {result.scope?.map((item: string, i: number) => (
                          <div key={i} className="flex gap-4 text-sm text-white/70">
                            <CheckCircle2 size={16} className="text-brand-cyan shrink-0 mt-0.5 opacity-60" />
                            {item}
                          </div>
                        ))}
                      </div>
                    </section>

                    <section className="space-y-5 opacity-80">
                      <h3 className="text-[10px] font-bold uppercase tracking-[0.3em] text-red-400 bg-red-400/5 w-fit px-2 py-1 rounded">III. Explicit Exclusions</h3>
                      <div className="space-y-4">
                        {result.exclusions?.map((item: string, i: number) => (
                          <div key={i} className="flex gap-4 text-sm text-white/40">
                            <XCircle size={16} className="text-red-400/50 shrink-0 mt-0.5" />
                            {item}
                          </div>
                        ))}
                      </div>
                    </section>
                  </div>

                  {result.ambiguities && result.ambiguities.length > 0 && (
                    <section className="space-y-5 bg-red-500/5 border border-red-500/10 p-8 rounded-3xl">
                      <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-red-400 flex items-center gap-2">
                        <AlertCircle size={14} />
                        Ambiguity Detection Layer
                      </h3>
                      <div className="grid md:grid-cols-2 gap-4">
                        {result.ambiguities.map((item: string, i: number) => (
                          <div key={i} className="flex gap-3 text-xs text-red-300/60 font-medium">
                            <span className="text-red-500 font-bold opacity-40">?</span>
                            {item}
                          </div>
                        ))}
                      </div>
                      <p className="text-[9px] text-red-500/40 uppercase tracking-widest mt-4">CRITICAL: Clarify these points to eliminate potential disputes.</p>
                    </section>
                  )}

                  <section className="grid grid-cols-2 md:grid-cols-4 gap-4 border-y border-white/5 py-10">
                    <div className="space-y-3">
                      <div className="text-[10px] font-black uppercase text-white/20 tracking-widest">Commercial Terms</div>
                      <div className="space-y-1">
                        <p className="text-sm text-brand-cyan font-bold">{result.payment_terms || "TBD"}</p>
                        <p className="text-[10px] text-white/30 uppercase">Fee structure defined</p>
                      </div>
                    </div>
                    <div className="space-y-3 border-l border-white/5 pl-4">
                      <div className="text-[10px] font-black uppercase text-white/20 tracking-widest">Iteration Policy</div>
                      <div className="space-y-1">
                        <p className="text-sm text-white/80 font-bold">{result.revisions || "2 Rounds Default"}</p>
                        <p className="text-[10px] text-white/30 uppercase">Revision limit enforced</p>
                      </div>
                    </div>
                    <div className="space-y-3 border-l border-white/5 pl-4">
                      <div className="text-[10px] font-black uppercase text-white/20 tracking-widest">Est. Timeline</div>
                      <div className="space-y-1">
                        <p className="text-sm text-white/80 font-bold">{result.deadlines || "7 Working Days"}</p>
                        <p className="text-[10px] text-white/30 uppercase">Delivery milestone</p>
                      </div>
                    </div>
                    <div className="space-y-3 border-l border-white/5 pl-4">
                      <div className="text-[10px] font-black uppercase text-white/20 tracking-widest">Risk Level</div>
                      <div className="space-y-1">
                        <p className={cn("text-sm font-bold", (result.risks?.length > 2) ? "text-red-400" : "text-brand-amber")}>
                          {result.risks?.length > 2 ? "CRITICAL" : "MANAGEABLE"}
                        </p>
                        <p className="text-[10px] text-white/30 uppercase">Inertia Analysis</p>
                      </div>
                    </div>
                  </section>

                  <div className="grid md:grid-cols-2 gap-12">
                    <div className="space-y-6">
                      <h3 className="text-[10px] font-bold uppercase tracking-[0.3em] text-white/30">Contractual Assumptions</h3>
                      <div className="glass-card p-8 rounded-3xl border border-white/5">
                        <ul className="space-y-4">
                          {result.assumptions?.map((item: string, i: number) => (
                            <li key={i} className="text-xs text-white/50 flex gap-4 leading-relaxed">
                              <Fingerprint size={14} className="shrink-0 text-white/10" />
                              {item}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                    <div className="space-y-6">
                      <h3 className="text-[10px] font-bold uppercase tracking-[0.3em] text-white/30">Risk Mitigation</h3>
                      <div className="space-y-4">
                        {result.risks?.map((item: string, i: number) => (
                          <div key={i} className="flex gap-4 p-4 rounded-2xl bg-white/2 border border-white/5 text-[11px] text-white/40 italic">
                            <Scale size={14} className="shrink-0 opacity-30 mt-0.5" />
                            {item}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="pt-20 pb-10 border-t border-white/5 mt-10">
                    <div className="text-center mb-16 opacity-30 italic text-[10px] uppercase tracking-widest">
                       Generated from full conversation context • Every ambiguity and risk is explicitly surfaced
                    </div>
                    <div className="grid grid-cols-2 gap-20">
                        <div className="space-y-10">
                          <div className="h-px bg-white/20 w-full" />
                          <div className="text-[9px] font-black uppercase tracking-[0.3em] text-white/20">Authorized Client Signature</div>
                        </div>
                        <div className="space-y-10 text-right">
                          <div className="h-px bg-white/20 w-full" />
                          <div className="text-[9px] font-black uppercase tracking-[0.3em] text-white/20">Date of Execution</div>
                        </div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <section className="space-y-3">
                    <h3 className="text-[10px] font-bold uppercase tracking-[0.3em] text-brand-amber">Academic Diagnosis</h3>
                    <p className="text-sm text-white/80 leading-relaxed border-l-2 border-brand-amber/40 pl-6 italic">
                      {result.diagnosis}
                    </p>
                    {result.confidence_score && (
                      <div className="text-[9px] text-brand-amber/40 uppercase font-black tracking-widest mt-4">Plan Integrity Score: {result.confidence_score}</div>
                    )}
                  </section>

                  <div className="grid md:grid-cols-2 gap-8">
                    <section className="space-y-4">
                      <h3 className="text-[10px] font-bold uppercase tracking-[0.3em] text-brand-amber/60">Core Topics</h3>
                      <div className="flex flex-wrap gap-2">
                        {result.required_topics?.map((topic: string, i: number) => (
                          <span key={i} className="px-3 py-1 bg-brand-amber/10 border border-brand-amber/20 rounded-md text-[10px] text-brand-amber font-bold">
                            {topic}
                          </span>
                        ))}
                      </div>
                    </section>
                    <section className="space-y-4">
                      <h3 className="text-[10px] font-bold uppercase tracking-[0.3em] text-red-400/60">Friction Points</h3>
                      <div className="space-y-2">
                        {result.difficulty_risks?.map((risk: string, i: number) => (
                          <div key={i} className="text-[11px] text-white/40 flex gap-2 italic">
                            <span className="text-red-400">!!</span> {risk}
                          </div>
                        ))}
                      </div>
                    </section>
                  </div>

                  <section className="space-y-6">
                    <h3 className="text-[10px] font-bold uppercase tracking-[0.3em] text-brand-amber">Action Protocol</h3>
                    <div className="grid gap-3">
                      {result.steps_to_complete?.map((step: string, i: number) => (
                        <div key={i} className="glass-card p-6 rounded-2xl border-l-4 border-brand-amber/20 bg-white/[0.01]">
                          <div className="text-[9px] font-black mb-2 opacity-30 tracking-widest text-brand-amber">PHASE 0{i + 1}</div>
                          <p className="text-sm md:text-base leading-relaxed">{step}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                </>
              )}
            </div>
          </div>

          {mode === TransformationMode.FREELANCER && result.client_message && (
            <div className="space-y-8 animate-in slide-in-from-bottom duration-1000">
              <div className="h-px bg-white/5 w-full" />
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-brand-cyan px-2 flex items-center gap-2">
                    <MessageSquare size={14} />
                    Final Step: Close the Loop
                  </h3>
                  <div className="text-[9px] font-mono text-white/20 uppercase tracking-widest">
                    AI-Optimized for higher acceptance
                  </div>
                </div>
                <div className="glass-card p-10 rounded-[2.5rem] border border-brand-cyan/20 bg-brand-cyan/[0.02] space-y-8 shadow-2xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-8 opacity-5">
                    <ClipboardCheck size={120} className="text-brand-cyan" />
                  </div>
                  <p className="text-base md:text-xl text-white/80 leading-relaxed font-medium italic relative z-10">
                    "{result.client_message}"
                  </p>
                  <div className="flex flex-col sm:flex-row gap-4 relative z-10">
                    <button 
                      onClick={() => {
                        navigator.clipboard.writeText(result.client_message);
                        alert("Message copied to clipboard!");
                      }}
                      className="flex-grow flex items-center justify-center gap-4 px-8 py-5 bg-brand-cyan text-brand-dark rounded-2xl text-[12px] font-black uppercase tracking-widest hover:scale-[1.02] transition-all shadow-xl shadow-brand-cyan/20"
                    >
                      <ClipboardCheck size={18} />
                      Copy Message & Send
                    </button>
                    <button 
                      onClick={exportAsPDF}
                      className="flex items-center justify-center gap-4 px-8 py-5 bg-white/5 border border-white/10 rounded-2xl text-[12px] font-black uppercase tracking-widest hover:bg-white/10 transition-all"
                    >
                      <Download size={18} />
                      Attach Brief (PDF)
                    </button>
                  </div>
                </div>
                <p className="text-[9px] text-white/20 uppercase tracking-[0.4em] text-center">
                  By sending this, you are explicitly documenting all risks and scope limits.
                </p>
              </div>
            </div>
          )}
        </>
      )}

      <div className="flex gap-4">
        {mode === TransformationMode.FREELANCER ? (
          <button 
            onClick={exportAsPDF}
            className="flex-1 py-5 bg-brand-cyan text-brand-dark rounded-2xl font-bold uppercase tracking-[0.2em] text-sm cyan-glow flex items-center justify-center gap-3 active:scale-95 transition-all shadow-xl"
          >
            <Download size={20} />
            Generate Legal Brief
          </button>
        ) : (
          <button 
            onClick={exportAsPDF}
            className="flex-1 py-5 bg-brand-amber text-brand-dark rounded-2xl font-bold uppercase tracking-[0.2em] text-sm amber-glow flex items-center justify-center gap-3 active:scale-95 transition-all shadow-xl"
          >
            <Download size={20} />
            Export Protocol TXT
          </button>
        )}
      </div>
    </div>
  );
};

function AIInsightsModule({ history, customKey }: { history: any[], customKey?: string | null }) {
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
      setError(err.message || 'Failed to synthesize insights.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Only auto-fetch if we haven't yet and have some items
    if (history.length >= 1 && !hasGenerated && !loading) {
      fetchInsights();
    }
  }, [history.length > 0]); // Trigger only when moving from 0 to 1+ records

  if (history.length < 1) {
    return (
      <div className="p-8 bg-white/5 border border-white/10 rounded-3xl text-center text-white/40">
        <Zap size={24} className="mx-auto mb-3 opacity-20" />
        <h3 className="text-[10px] font-black tracking-widest uppercase mb-1">AI Insights Offline</h3>
        <p className="text-xs">Minimum 1 record required for analysis.</p>
      </div>
    );
  }

  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="p-8 bg-gradient-to-br from-brand-cyan/15 to-brand-amber/5 border border-white/5 rounded-3xl relative overflow-hidden shadow-2xl"
    >
      <div className="absolute top-0 right-0 p-6 opacity-[0.03] rotate-12 pointer-events-none">
        <Zap size={120} className="text-brand-cyan" />
      </div>
      <div className="relative z-10">
        <div className="flex justify-between items-start mb-4">
          <h3 className="text-[10px] font-black tracking-widest text-brand-cyan uppercase flex items-center gap-2">
            <Zap size={12} className={loading ? "animate-pulse" : error === 'QUOTA_EXCEEDED' ? "" : "cyan-glow"} />
            AI Insights
          </h3>
          {hasGenerated && error !== 'QUOTA_EXCEEDED' && (
            <button 
              onClick={fetchInsights}
              disabled={loading}
              className="text-[9px] font-black text-white/20 uppercase hover:text-brand-cyan transition-colors disabled:opacity-30 flex items-center gap-1"
            >
              <RefreshCw size={10} className={loading ? "animate-spin" : ""} />
              Re-Synthesize
            </button>
          )}
        </div>
        {loading ? (
          <div className="text-sm md:text-base text-white/40 leading-relaxed font-medium italic animate-pulse">
            Sifting through your digital shadow...
          </div>
        ) : (error === 'QUOTA_EXCEEDED' || (error && (error.includes('429') || error.toLowerCase().includes('quota')))) ? (
          <div className="space-y-4">
            <div className="text-sm md:text-base text-white/40 leading-relaxed font-medium italic">
              Daily analysis capacity reached. AI synthesis will resume once the signal resets (typically within 24 hours).
            </div>
            <div className="flex items-center gap-2 px-4 py-2 bg-brand-cyan/5 border border-brand-cyan/20 rounded-xl w-fit">
              <Clock size={12} className="text-brand-cyan" />
              <span className="text-[9px] font-bold text-brand-cyan uppercase tracking-tighter">Waiting for Signal Refresh</span>
            </div>
          </div>
        ) : error ? (
          <div className="text-sm text-red-400 italic flex items-center gap-2">
            <AlertTriangle size={14} /> {error}
          </div>
        ) : (
          <p className="text-sm md:text-base text-white/90 leading-relaxed font-medium italic">
            {insights || "Ready to analyze your productivity patterns."}
          </p>
        )}
      </div>
    </motion.div>
  );
}

const HistoryPage = ({ user, customKey }: { user: User | null, customKey: string | null }) => {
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
      const newDocs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      
      if (isLoadMore) {
        setHistory(prev => [...prev, ...newDocs]);
      } else {
        setHistory(newDocs);
      }

      const newLastDoc = snapshot.docs[snapshot.docs.length - 1];
      setLastDoc(newLastDoc as QueryDocumentSnapshot || null);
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
    const errInfo = {
      error: error instanceof Error ? error.message : String(error),
      authInfo: {
        userId: user?.uid,
        email: user?.email,
        emailVerified: user?.emailVerified,
      },
      operationType,
      path
    };
    console.error('Firestore Error Detail:', JSON.stringify(errInfo, null, 2));
    // Optional: show a more technical alert if in development or if needed
    // alert(`Operation failed: ${operationType}\n${error.message || error}`);
  };

  const handleDelete = async (id: string, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    
    if (!id) return;
    
    const confirmed = window.confirm("Are you sure you want to delete this record permanently?");
    if (!confirmed) return;
    
    console.log("Initiating delete for document ID:", id);
    
    // Optimistic UI update
    const previousHistory = [...history];
    const previousSelected = [...selectedIds];
    
    setHistory(prev => prev.filter(item => item.id !== id));
    setSelectedIds(prev => prev.filter(sid => sid !== id));
    
    try {
      const docRef = doc(db, 'transformations', id);
      await deleteDoc(docRef);
      console.log("Successfully deleted document:", id);
    } catch (err: any) {
      handleFirestoreError(err, 'delete', `transformations/${id}`);
      // Revert on error
      setHistory(previousHistory);
      setSelectedIds(previousSelected);
      alert("Something went wrong. Could not delete record.");
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    
    const count = selectedIds.length;
    const confirmed = window.confirm(`Delete ${count} selected records forever?`);
    if (!confirmed) return;
    
    const idsToDelete = [...selectedIds];
    const previousHistory = [...history];
    const previousSelected = [...selectedIds];
    
    console.log("Initiating bulk delete for IDs:", idsToDelete);
    
    // Optimistic UI update
    setHistory(prev => prev.filter(item => !idsToDelete.includes(item.id)));
    setSelectedIds([]);
    
    try {
      const batch = writeBatch(db);
      idsToDelete.forEach(id => {
        batch.delete(doc(db, 'transformations', id));
      });
      await batch.commit();
      console.log("Successfully completed bulk delete");
    } catch (err: any) {
      handleFirestoreError(err, 'bulk-delete', 'transformations');
      // Revert on error
      setHistory(previousHistory);
      setSelectedIds(previousSelected);
      alert("Failed to delete some records. Please try again.");
    }
  };

  const handleBulkExport = async () => {
    if (selectedIds.length === 0) return;
    setIsExporting(true);
    const selectedHistory = history.filter(h => selectedIds.includes(h.id));
    const zip = new JSZip();
    
    try {
      for (const h of selectedHistory) {
        const title = h.structuredOutput?.title || `transformation_${h.id.slice(0, 6)}`;
        const safeTitle = title.replace(/[^a-z0-9]/gi, '_').toLowerCase();
        
        // Export as JSON
        zip.file(`${safeTitle}.json`, JSON.stringify(h, null, 2));
        
        // Export as Human Readable TXT
        let txt = `MUKHTALIF AI - DETERMINISTIC OUTPUT BRIEF\n`;
        txt += `==========================================\n\n`;
        txt += `TITLE: ${title}\n`;
        txt += `MODE: ${h.mode?.toUpperCase() || 'UNKNOWN'}\n`;
        txt += `TIMESTAMP: ${h.timestamp?.toDate ? h.timestamp.toDate().toISOString() : 'N/A'}\n\n`;
        txt += `--- RAW INPUT TEXT ---\n\n`;
        txt += `${h.input}\n\n`;
        txt += `--- STRUCTURED OUTPUT ---\n\n`;
        
        if (h.mode === TransformationMode.FREELANCER) {
          txt += `EXECUTIVE SUMMARY: ${h.structuredOutput.summary}\n\n`;
          txt += `SCOPE OF WORK:\n${(h.structuredOutput.scope || []).map((s: string) => ` - [ ] ${s}`).join('\n')}\n\n`;
          if (h.structuredOutput.exclusions) {
            txt += `EXCLUSIONS:\n${(h.structuredOutput.exclusions || []).map((e: string) => ` - [X] ${e}`).join('\n')}\n\n`;
          }
          txt += `PAYMENT TERMS: ${h.structuredOutput.payment_terms}\n`;
          txt += `REVISIONS: ${h.structuredOutput.revisions}\n`;
        } else {
          txt += `DIAGNOSIS: ${h.structuredOutput.diagnosis}\n\n`;
          txt += `CORE TOPICS: ${(h.structuredOutput.required_topics || []).join(', ')}\n\n`;
          txt += `RECOVERY PROTOCOL:\n${(h.structuredOutput.steps_to_complete || []).map((s: string, i: number) => ` ${i+1}. ${s}`).join('\n')}\n`;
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
    
    const newTitle = window.prompt("Enter new title for this transformation:", oldTitle);
    if (newTitle === null || newTitle === oldTitle) return;
    
    const trimmedTitle = newTitle.trim();
    if (trimmedTitle === "") {
      alert("Title cannot be empty.");
      return;
    }

    console.log("Updating title for:", id, "to:", trimmedTitle);

    // Optimistic update
    const previousHistory = [...history];
    setHistory(prev => prev.map(item => item.id === id ? {
      ...item, 
      structuredOutput: { ...item.structuredOutput, title: trimmedTitle }
    } : item));

    try {
      const docRef = doc(db, 'transformations', id);
      await updateDoc(docRef, {
        'structuredOutput.title': trimmedTitle
      });
      console.log("Successfully updated title in Firestore");
    } catch (err: any) {
      handleFirestoreError(err, 'update-title', `transformations/${id}`);
      // Revert on error
      setHistory(previousHistory);
      alert("Failed to update title. Please check your network.");
    }
  };

  const filteredHistory = React.useMemo(() => {
    return history.filter(record => {
      const matchesSearch = record.input.toLowerCase().includes(searchTerm.toLowerCase()) || 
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
      let result = 0;
      if (sortBy === 'date') {
        const tA = a.timestamp?.toMillis ? a.timestamp.toMillis() : 0;
        const tB = b.timestamp?.toMillis ? b.timestamp.toMillis() : 0;
        result = tA - tB;
      } else if (sortBy === 'title') {
        result = (a.structuredOutput?.title || '').localeCompare(b.structuredOutput?.title || '');
      } else if (sortBy === 'length') {
        result = a.input.length - b.input.length;
      }
      return sortOrder === 'desc' ? -result : result;
    });
  }, [history, searchTerm, filterMode, dateRange, sortBy, sortOrder]);

  const toggleSelect = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedIds(prev => prev.includes(id) ? prev.filter(sid => sid !== id) : [...prev, id]);
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredHistory.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredHistory.map(h => h.id));
    }
  };

  return (
    <div className="space-y-10">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <h2 className="text-4xl font-black tracking-tighter">HISTORY</h2>
          <p className="text-white/40 text-[11px] font-bold uppercase tracking-[0.4em]">Past transformations and briefs.</p>
        </div>
        <div className="flex gap-3">
          <button 
            onClick={fetchHistory}
            className="p-3 bg-white/5 border border-white/10 text-white/40 rounded-xl hover:text-brand-cyan hover:bg-white/10 transition-all flex items-center justify-center"
            title="Manual Sync"
          >
            <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </header>

      <AIInsightsModule history={history} customKey={customKey} />

      <div className="glass-card p-8 rounded-3xl space-y-8 border border-white/5 shadow-inner background-shimmer sticky top-20 z-40 backdrop-blur-3xl">
        <div className="grid md:grid-cols-4 gap-6">
          <div className="md:col-span-2 space-y-3">
            <label className="text-[10px] font-black text-white/20 uppercase tracking-[0.2em]">Search</label>
            <div className="relative">
              <Filter className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20" size={14} />
              <input 
                type="text" 
                placeholder="Query keyword or title..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-2xl pl-12 pr-4 py-4 text-sm focus:outline-none focus:border-brand-cyan/40 transition-all placeholder:text-white/10"
              />
            </div>
          </div>
          <div className="space-y-3">
            <label className="text-[10px] font-black text-white/20 uppercase tracking-[0.2em]">Filter Mode</label>
            <select 
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value as any)}
              className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-4 text-sm focus:outline-none focus:border-brand-cyan/40 transition-all cursor-pointer text-white [&>option]:bg-brand-dark [&>option]:text-white"
            >
              <option value="all">All Channels</option>
              <option value={TransformationMode.FREELANCER}>Professional</option>
              <option value={TransformationMode.STUDENT}>Academic</option>
            </select>
          </div>
          <div className="space-y-3">
            <label className="text-[10px] font-black text-white/20 uppercase tracking-[0.2em]">Sort Order</label>
            <div className="flex gap-2">
              <select 
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="flex-1 bg-white/5 border border-white/10 rounded-2xl px-4 py-4 text-sm focus:outline-none focus:border-brand-cyan/40 transition-all cursor-pointer text-white [&>option]:bg-brand-dark [&>option]:text-white"
              >
                <option value="date">By Date</option>
                <option value="title">Alphabetical</option>
                <option value="length">By Size</option>
              </select>
              <button 
                onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                className="p-4 bg-white/5 border border-white/10 rounded-2xl hover:bg-white/10 transition-all text-white/40 hover:text-brand-cyan"
              >
                <ArrowUpDown size={20} />
              </button>
            </div>
          </div>
        </div>

        <div className="pt-6 border-t border-white/5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex flex-col md:flex-row md:items-center gap-4 md:gap-6">
              <label className="text-[10px] font-black text-white/20 uppercase tracking-[0.2em] shrink-0">Date Range</label>
              <div className="flex flex-wrap items-center gap-3">
                <input 
                  type="date" 
                  value={dateRange.start}
                  onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-[11px] focus:outline-none text-white/60 [color-scheme:dark]"
                />
                <span className="text-white/10">—</span>
                <input 
                  type="date" 
                  value={dateRange.end}
                  onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-[11px] focus:outline-none text-white/60 [color-scheme:dark]"
                />
                {(searchTerm || filterMode !== 'all' || dateRange.start || dateRange.end) && (
                  <button 
                    onClick={() => {
                      setSearchTerm('');
                      setFilterMode('all');
                      setDateRange({ start: '', end: '' });
                    }}
                    className="ml-4 p-2 text-red-400 hover:bg-red-400/10 rounded-lg transition-all"
                    title="Reset Filters"
                  >
                    <XCircle size={16} />
                  </button>
                )}
              </div>
            </div>
            
            {filteredHistory.length > 0 && (
              <div className="flex items-center gap-4">
                <button 
                  onClick={toggleSelectAll}
                  className="text-[10px] font-black uppercase tracking-widest text-brand-cyan hover:text-white transition-colors"
                >
                  {selectedIds.length === filteredHistory.length ? "Deselect All" : "Select All"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {selectedIds.length > 0 && (
          <motion.div 
            initial={{ y: 50, opacity: 0, scale: 0.95 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 50, opacity: 0, scale: 0.95 }}
            className="fixed bottom-24 md:bottom-12 left-1/2 -translate-x-1/2 z-[200] w-[95%] max-w-2xl bg-[#0a0a0a]/95 backdrop-blur-3xl border border-brand-cyan/40 rounded-[2.5rem] p-6 shadow-[0_30px_100px_rgba(0,0,0,0.9),0_0_30px_rgba(0,255,255,0.15)] flex items-center justify-between"
          >
            <div className="flex flex-col">
              <span className="text-[12px] font-black text-brand-cyan uppercase tracking-widest">{selectedIds.length} SELECTED</span>
              <span className="text-[9px] text-white/40 uppercase font-mono tracking-tighter">Bulk Operations Active</span>
            </div>
            
            <div className="flex gap-2 sm:gap-4">
              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  handleBulkExport();
                }}
                disabled={isExporting}
                className="flex items-center justify-center gap-2 px-5 sm:px-8 py-4 bg-white/5 border border-white/10 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-brand-cyan hover:text-brand-dark hover:border-brand-cyan transition-all disabled:opacity-50 active:scale-95"
              >
                {isExporting ? <RefreshCw size={14} className="animate-spin" /> : <Download size={14} />}
                <span className="hidden xs:inline">Export ZIP</span>
              </button>
              
              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  handleBulkDelete();
                }}
                className="flex items-center justify-center gap-2 px-5 sm:px-8 py-4 bg-red-500/10 border border-red-500/20 rounded-2xl text-[10px] font-black uppercase tracking-widest text-red-500 hover:bg-red-500 hover:text-white hover:border-red-500 transition-all active:scale-95"
              >
                <Trash2 size={14} />
                <span className="hidden xs:inline">Delete selected</span>
              </button>

              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedIds([]);
                }}
                className="p-4 bg-white/5 border border-white/10 rounded-2xl text-white/40 hover:text-white transition-all active:scale-95"
                title="Clear Selection"
              >
                <XCircle size={20} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {loading && history.length === 0 ? (
        <div className="grid md:grid-cols-2 gap-6 pb-20">
          {[1,2,3,4].map(i => (
            <div key={i} className="glass-card p-8 rounded-[2rem] h-64 border border-white/5 animate-pulse flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex justify-between">
                  <div className="w-24 h-4 bg-white/5 rounded-full" />
                  <div className="w-20 h-4 bg-white/5 rounded-full" />
                </div>
                <div className="w-3/4 h-8 bg-white/10 rounded-xl" />
                <div className="w-full h-12 bg-white/5 rounded-xl" />
              </div>
              <div className="w-full h-4 bg-white/5 rounded-full" />
            </div>
          ))}
        </div>
      ) : filteredHistory.length === 0 ? (
        <div className="pt-20 text-center space-y-6 opacity-20">
          <div className="relative w-24 h-24 mx-auto">
            <History className="absolute inset-0 m-auto" size={48} strokeWidth={1} />
            <motion.div 
              animate={{ rotate: 360 }}
              transition={{ duration: 10, repeat: Infinity, ease: "linear" }}
              className="absolute inset-0 border border-dashed border-white/20 rounded-full"
            />
          </div>
          <div className="text-[11px] font-black uppercase tracking-[0.5em]">
            {user ? 'No history found.' : 'Sign in with Google in Settings to view saved history.'}
          </div>
        </div>
      ) : (
        <>
          <div className="grid md:grid-cols-2 gap-6 pb-40">
            {filteredHistory.map((record) => (
            <motion.div
              layout
              key={record.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              whileHover={{ y: -4 }}
              onClick={(e) => {
                if (selectedIds.length > 0) {
                  toggleSelect(record.id, e);
                } else {
                  navigate('/output', { state: { result: record.structuredOutput, mode: record.mode, input: record.input } });
                }
              }}
              className={cn(
                "glass-card p-8 rounded-[2rem] space-y-6 cursor-pointer group relative border transition-all duration-500 shadow-2xl",
                selectedIds.includes(record.id) ? "border-brand-cyan/60 bg-brand-cyan/10 shadow-[0_0_40px_rgba(0,255,255,0.1)]" : "border-white/5 hover:border-white/10"
              )}
            >
              {/* Selection Checkbox */}
              <div 
                onClick={(e) => toggleSelect(record.id, e)}
                className={cn(
                  "absolute top-6 left-6 w-7 h-7 rounded-lg border-2 transition-all flex items-center justify-center z-[70]",
                  selectedIds.includes(record.id) ? "bg-brand-cyan border-brand-cyan shadow-[0_0_15px_rgba(0,255,255,0.5)]" : "border-white/10 group-hover:border-white/30 bg-white/10"
                )}
              >
                {selectedIds.includes(record.id) && <Check size={16} className="text-brand-dark" strokeWidth={4} />}
              </div>

              <div className="flex justify-between items-start pl-10">
                <div className={cn(
                  "px-4 py-1 rounded-full text-[9px] font-black tracking-[0.2em] uppercase",
                  record.mode === TransformationMode.FREELANCER ? "bg-brand-cyan/10 text-brand-cyan border border-brand-cyan/20" : "bg-brand-amber/10 text-brand-amber border border-brand-amber/20"
                )}>
                  {record.mode}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[10px] opacity-20 font-mono italic">
                    {record.timestamp?.toDate ? record.timestamp.toDate().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: '2-digit' }) : 'Just now'}
                  </span>
                  <div className="flex gap-3 opacity-80 group-hover:opacity-100 transition-all relative z-[100]">
                    <button 
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleEditTitle(record.id, record.structuredOutput?.title || 'Untitled', e);
                      }}
                      className="text-white hover:text-brand-cyan p-4 bg-white/10 hover:bg-white/20 rounded-2xl border border-white/20 transition-all flex items-center justify-center shadow-xl active:scale-90"
                      title="Edit Title"
                    >
                      <Settings size={18} />
                    </button>
                    <button 
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleDelete(record.id, e);
                      }}
                      className="text-red-400 hover:text-red-500 p-4 bg-white/10 hover:bg-red-500/20 rounded-2xl border border-white/20 transition-all flex items-center justify-center shadow-xl active:scale-90"
                      title="Delete Record"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-3 pl-2">
                <h4 className="font-black text-xl leading-tight group-hover:text-brand-cyan transition-colors tracking-tight">{record.structuredOutput?.title || "Untitled Synthesis"}</h4>
                <p className="text-xs text-white/30 line-clamp-3 italic leading-relaxed font-medium">"{record.input || 'No input content available.'}"</p>
              </div>
              
              <div className="pt-4 border-t border-white/5 flex items-center justify-between text-[10px] font-black text-white/10 uppercase tracking-[0.2em]">
                <div className="flex items-center gap-2">
                   <div className="w-1.5 h-1.5 rounded-full bg-brand-cyan/20" />
                   <span>S-0{record.mode === TransformationMode.FREELANCER ? '1' : '2'} PROTOCOL</span>
                </div>
                <ArrowRight className="opacity-0 group-hover:opacity-40 transition-all translate-x-[-10px] group-hover:translate-x-0" size={14} />
              </div>
            </motion.div>
          ))}
        </div>
        {hasMore && (
          <div className="flex justify-center pt-8 pb-20">
            <button
               onClick={() => fetchHistory(true)}
               disabled={loadingMore}
               className="px-10 py-5 bg-white/5 border border-white/10 rounded-3xl text-white/40 text-[10px] font-black uppercase tracking-[0.4em] hover:bg-white/10 hover:text-brand-cyan transition-all disabled:opacity-30 flex items-center gap-3"
            >
              {loadingMore && <RefreshCw size={14} className="animate-spin text-brand-cyan" />}
              {loadingMore ? 'Syncing Records...' : 'Load More History'}
            </button>
          </div>
        )}
      </>
    )}
  </div>
);
};

const SettingsPage = ({ user, customKey, onKeyUpdate }: { user: User | null, customKey: string | null, onKeyUpdate: (key: string | null) => void }) => {
  const [prefs, setPrefs] = useState({
    defaultMode: 'freelancer',
    detailVelocity: 'maximum',
    persistence: true,
    audioFeed: false
  });

  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (e: any) {
      console.error(e);
      let errorMsg = "Login failed. Please try again.";
      if (e.code === 'auth/unauthorized-domain') {
        errorMsg = "Unauthorized Domain: This domain (" + window.location.hostname + ") is not listed in your Firebase project. Please add it to Authorized Domains in the Firebase Console (Authentication > Settings > Authorized Domains).";
      } else if (e.code === 'auth/popup-blocked') {
        errorMsg = "Popup Blocked: Please allow popups for this site to sign in with Google.";
      } else if (e.code === 'auth/cancelled-popup-request' || e.code === 'auth/popup-closed-by-user') {
        errorMsg = "Login was cancelled.";
      } else if (e.code === 'auth/admin-restricted-operation' || e.code === 'auth/operation-not-allowed') {
        errorMsg = "Sign-in is currently restricted in Firebase Authentication settings. Please enable Google Sign-In and allow account creation in the Firebase Console.";
      } else if (e.message) {
        errorMsg = `Login Failed: ${e.message}`;
      }
      alert(errorMsg);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = () => signOut(auth);

  return (
    <div className="space-y-16 max-w-4xl mx-auto">
      <header className="space-y-4">
        <h2 className="text-4xl font-black tracking-tighter italic">App <span className="text-brand-amber">Settings</span></h2>
        <p className="text-white/40 text-[11px] font-bold uppercase tracking-[0.4em]">Customize your experience.</p>
      </header>

      <div className="grid lg:grid-cols-3 gap-12">
        <div className="lg:col-span-2 space-y-12">
          <section className="space-y-6">
            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-white/20 mb-4 px-2">Account Details</h3>
            {user && !user.isAnonymous ? (
              <div className="glass-card rounded-3xl p-8 border border-white/5 relative overflow-hidden group">
                <div className="absolute top-[-10%] right-[-10%] w-[40%] h-[120%] bg-brand-cyan/5 rounded-full blur-[80px]" />
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 relative z-10">
                  <div className="flex flex-col md:flex-row items-center md:items-start gap-6 text-center md:text-left">
                    <div className="relative">
                      <div className="absolute -inset-1 bg-brand-cyan/40 rounded-full blur-sm animate-pulse" />
                      {user.photoURL ? (
                        <img src={user.photoURL} alt="User" className="w-20 h-20 rounded-full border-2 border-white/20 relative z-10" referrerPolicy="no-referrer" />
                      ) : (
                        <div className="w-20 h-20 rounded-full bg-brand-cyan/10 flex items-center justify-center border-2 border-brand-cyan/30 text-brand-cyan text-3xl font-black relative z-10">
                          {user.displayName?.[0] || 'U'}
                        </div>
                      )}
                    </div>
                    <div className="space-y-1">
                      <div className="text-2xl font-black tracking-tight">{user.displayName}</div>
                      <div className="text-xs font-mono text-white/40 lowercase">{user.email}</div>
                      <div className="pt-2 flex flex-wrap justify-center md:justify-start gap-2">
                        <span className="px-2 py-0.5 bg-green-500/10 text-green-500 text-[8px] font-black uppercase tracking-widest rounded-md border border-green-500/20">Verified</span>
                        <span className="px-2 py-0.5 bg-brand-cyan/10 text-brand-cyan text-[8px] font-black uppercase tracking-widest rounded-md border border-brand-cyan/20">Pro Access</span>
                      </div>
                    </div>
                  </div>
                  <button 
                    onClick={handleSignOut}
                    className="px-8 py-3 bg-red-500/10 border border-red-500/30 rounded-xl text-[10px] uppercase font-black tracking-widest text-red-400 hover:bg-red-500 hover:text-white transition-all shadow-lg"
                  >
                    Sign Out
                  </button>
                </div>
              </div>
            ) : (
              <button 
                onClick={handleGoogleLogin}
                disabled={isLoggingIn}
                className={cn(
                  "w-full group relative p-[1px] rounded-3xl overflow-hidden bg-gradient-to-r from-brand-cyan to-brand-amber transition-all",
                  isLoggingIn ? "opacity-50 cursor-not-allowed" : "hover:shadow-[0_0_40px_rgba(0,229,255,0.2)]"
                )}
              >
                <div className="bg-brand-dark px-6 md:px-10 py-6 rounded-3xl flex flex-col md:flex-row items-center justify-center gap-4 group-hover:bg-transparent transition-all">
                  {isLoggingIn ? (
                    <RefreshCw size={20} className="text-brand-cyan animate-spin" />
                  ) : (
                    <Zap size={20} className="text-brand-cyan group-hover:text-brand-dark" />
                  )}
                  <span className="text-xs md:text-sm text-center md:text-left font-black uppercase tracking-[0.3em] group-hover:text-brand-dark">
                    {isLoggingIn ? "Establishing Neural link..." : "Sign in with Google"}
                  </span>
                </div>
              </button>
            )}
          </section>

          <section className="space-y-6">
            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-white/20 mb-4 px-2">Preferences</h3>
            <div className="glass-card rounded-3xl divide-y divide-white/5 overflow-hidden border border-white/5">
              <div className="p-8 flex justify-between items-center group hover:bg-white/[0.02] transition-all">
                <div className="space-y-1">
                  <div className="text-sm font-black tracking-tight group-hover:text-brand-cyan transition-colors">Default Mode</div>
                  <div className="text-[9px] opacity-30 uppercase tracking-[0.1em] font-medium">Starting mode for transformations</div>
                </div>
                <select 
                  value={prefs.defaultMode}
                  onChange={(e) => setPrefs(p => ({ ...p, defaultMode: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-lg px-4 py-2 text-[10px] font-black uppercase text-brand-cyan focus:outline-none"
                >
                  <option value="freelancer">Professional</option>
                  <option value="student">Academic</option>
                  <option value="auto">Autonomous</option>
                </select>
              </div>

              <div className="p-8 flex justify-between items-center group hover:bg-white/[0.02] transition-all">
                <div className="space-y-1">
                  <div className="text-sm font-black tracking-tight group-hover:text-brand-cyan transition-colors">Auto-Save</div>
                  <div className="text-[9px] opacity-30 uppercase tracking-[0.1em] font-medium">Automatically save results to history</div>
                </div>
                <button 
                  onClick={() => setPrefs(p => ({ ...p, persistence: !p.persistence }))}
                  className={cn(
                    "w-12 h-6 rounded-full transition-all relative",
                    prefs.persistence ? "bg-brand-cyan" : "bg-white/10"
                  )}
                >
                  <div className={cn(
                    "absolute top-1 w-4 h-4 rounded-full bg-white transition-all",
                    prefs.persistence ? "left-7" : "left-1"
                  )} />
                </button>
              </div>

              <div className="p-8 flex justify-between items-center group hover:bg-white/[0.02] transition-all">
                <div className="space-y-1">
                  <div className="text-sm font-black tracking-tight group-hover:text-brand-cyan transition-colors">Complexity Level</div>
                  <div className="text-[9px] opacity-30 uppercase tracking-[0.1em] font-medium">How detailed the output should be</div>
                </div>
                <select 
                  value={prefs.detailVelocity}
                  onChange={(e) => setPrefs(p => ({ ...p, detailVelocity: e.target.value }))}
                  className="bg-white/5 border border-white/10 rounded-lg px-4 py-2 text-[10px] font-black uppercase text-brand-cyan focus:outline-none"
                >
                  <option value="minimum">Simple</option>
                  <option value="balanced">Balanced</option>
                  <option value="maximum">Detailed</option>
                </select>
              </div>

              <div className="p-8 flex justify-between items-center group hover:bg-white/[0.02] transition-all">
                <div className="space-y-1">
                  <div className="text-sm font-black tracking-tight group-hover:text-brand-cyan transition-colors">Sound Effects</div>
                  <div className="text-[9px] opacity-30 uppercase tracking-[0.1em] font-medium">Sonic confirmation of success</div>
                </div>
                <button 
                  onClick={() => setPrefs(p => ({ ...p, audioFeed: !p.audioFeed }))}
                  className={cn(
                    "w-12 h-6 rounded-full transition-all relative",
                    prefs.audioFeed ? "bg-brand-amber" : "bg-white/10"
                  )}
                >
                  <div className={cn(
                    "absolute top-1 w-4 h-4 rounded-full bg-white transition-all",
                    prefs.audioFeed ? "left-7" : "left-1"
                  )} />
                </button>
              </div>
            </div>
          </section>

          <section className="space-y-6">
            <div className="flex items-center justify-between px-2">
              <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-white/20">LLM Configuration</h3>
              <div className="flex items-center gap-2">
                <div className={`w-1.5 h-1.5 rounded-full ${SYSTEM_KEY_ACTIVE ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
                <span className="text-[9px] font-bold uppercase tracking-tighter text-white/40">
                  {SYSTEM_KEY_ACTIVE ? 'System Key Active' : 'System Key Missing'}
                </span>
              </div>
            </div>
            <div className="glass-card rounded-3xl p-8 border border-white/5 space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-white/40">Manual Override Key</label>
                <div className="flex gap-2">
                  <input 
                    type="password"
                    placeholder="Enter GEMINI_API_KEY override..."
                    value={customKey || ''}
                    onChange={(e) => onKeyUpdate(e.target.value || null)}
                    className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-xs font-mono text-brand-cyan focus:outline-none focus:border-brand-cyan/40 transition-all shadow-inner"
                  />
                  {customKey && (
                     <button 
                       onClick={() => onKeyUpdate(null)}
                       className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-500 hover:bg-red-500 hover:text-white transition-all shadow-lg"
                       title="Clear override"
                     >
                       <XCircle size={18} />
                     </button>
                  )}
                </div>
                <p className="text-[10px] text-white/30 font-medium mt-2 leading-relaxed italic">
                  Neural engine status: {customKey ? 'Using Local Override' : (SYSTEM_KEY_ACTIVE ? 'Using System Standard' : 'Disconnected')}
                </p>
              </div>
            </div>
          </section>
        </div>

        <div className="space-y-8">
           <div className="p-8 space-y-4">
             <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-white/20">System Info</h4>
             <div className="space-y-3 text-[10px] font-mono text-white/30">
                <div className="flex justify-between">
                  <span>Engine</span>
                  <span>v1.0.4-PRO</span>
                </div>
                <div className="flex justify-between">
                  <span>LLM Core</span>
                  <span>Gemini-3-Flash</span>
                </div>
                <div className="flex justify-between">
                  <span>Storage</span>
                  <span>NoSQL Nexus</span>
                </div>
                <div className="flex justify-between">
                  <span>Owner ID</span>
                  <span className="text-brand-cyan truncate ml-4">{user ? `${user.uid.slice(0, 8)}...` : 'Guest'}</span>
                </div>
             </div>
           </div>
        </div>
      </div>

      <footer className="pt-20 text-center space-y-6 pb-20 border-t border-white/5">
        <div className="flex justify-center gap-12">
          <div className="text-4xl font-black tracking-tighter opacity-10 italic">MUKHTALIF</div>
          <div className="text-4xl font-black tracking-tighter opacity-10 italic">TRANSFORM</div>
        </div>
        <div className="flex flex-col items-center gap-2">
          <p className="text-[10px] text-white/10 uppercase tracking-[0.8em] font-medium">Vision Alpha • Document Transformation Engine</p>
          <div className="flex gap-4">
             <div className="w-1 h-1 bg-brand-cyan/20 rounded-full" />
             <div className="w-1 h-1 bg-brand-amber/20 rounded-full" />
             <div className="w-1 h-1 bg-brand-cyan/20 rounded-full" />
          </div>
        </div>
      </footer>
    </div>
  );
};

const AdminPage = ({ user }: { user: User | null }) => {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await fetch('/api/admin/stats');
        const data = await res.json();
        setStats(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, []);

  // Mock chart data if none exists
  const chartData = [
    { name: '04:00', load: 12 },
    { name: '08:00', load: 45 },
    { name: '12:00', load: 38 },
    { name: '16:00', load: 65 },
    { name: '20:00', load: 89 },
    { name: '00:00', load: 24 }
  ];

  return (
    <div className="space-y-12">
      <header className="flex justify-between items-end">
        <div className="space-y-2">
          <h2 className="text-4xl font-black tracking-tighter italic">Admin <span className="text-brand-cyan">Dashboard</span></h2>
          <p className="text-white/40 text-[11px] font-bold uppercase tracking-[0.3em]">System statistics and performance.</p>
        </div>
        <div className="text-right">
          <div className="text-[10px] font-black text-brand-cyan uppercase tracking-widest bg-brand-cyan/10 px-3 py-1 rounded-full border border-brand-cyan/20">System Nominal</div>
        </div>
      </header>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Total Tasks", value: stats?.totalTransformations || 342, trend: "+12%", color: "brand-cyan" },
          { label: "Active Users", value: stats?.activeUsers || 89, trend: "+5%", color: "brand-amber" },
          { label: "Success Rate", value: "98.4%", trend: "+0.2%", color: "white" },
          { label: "Response Time", value: "42ms", trend: "-10%", color: "brand-cyan" }
        ].map((stat, i) => (
          <div key={i} className="glass-card p-6 rounded-3xl border border-white/5 space-y-3 relative overflow-hidden group">
            <div className={`absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity text-${stat.color}`}>
              <Zap size={32} />
            </div>
            <div className="text-[9px] font-bold uppercase tracking-widest text-white/30">{stat.label}</div>
            <div className="text-3xl font-black tracking-tighter">{stat.value}</div>
            <div className="text-[9px] font-mono text-brand-cyan">{stat.trend} v/s LAST CYCLE</div>
          </div>
        ))}
      </div>

      <section className="glass-card p-8 rounded-[2rem] border border-white/5 space-y-8 relative overflow-hidden">
        <div className="absolute top-[-20%] right-[-10%] w-[50%] h-[50%] bg-brand-cyan/5 rounded-full blur-[100px]" />
        
        <header className="flex justify-between items-center relative z-10">
          <h3 className="text-xs font-black uppercase tracking-[0.4em] text-white/50">Activity Flow</h3>
          <div className="flex gap-4 text-[9px] font-bold uppercase text-white/20">
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-brand-cyan" /> SYSTEM LOAD
            </div>
          </div>
        </header>

        <div className="h-64 w-full relative z-10">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="colorLoad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#00E5FF" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="#00E5FF" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#ffffff05" vertical={false} />
              <XAxis 
                dataKey="name" 
                axisLine={false} 
                tickLine={false} 
                tick={{fill: 'rgba(255,255,255,0.2)', fontSize: 10, fontWeight: 'bold'}} 
              />
              <Tooltip 
                contentStyle={{backgroundColor: '#0a0a0a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px'}}
                itemStyle={{color: '#00E5FF', fontSize: 12, fontWeight: 'bold'}}
              />
              <Area 
                type="monotone" 
                dataKey="load" 
                stroke="#00E5FF" 
                fillOpacity={1} 
                fill="url(#colorLoad)" 
                strokeWidth={3}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="grid md:grid-cols-2 gap-6">
        <section className="glass-card p-8 rounded-[2rem] border border-white/5 space-y-6">
          <h3 className="text-xs font-black uppercase tracking-widest text-white/40 pb-4 border-b border-white/5">Mode Distribution</h3>
          <div className="space-y-6">
            <div className="space-y-3">
              <div className="flex justify-between text-[10px] font-black uppercase tracking-widest">
                <span>Freelance Mode</span>
                <span className="text-brand-cyan">64%</span>
              </div>
              <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: '64%' }}
                  transition={{ duration: 1.5, ease: "circOut" }}
                  className="h-full bg-brand-cyan cyan-glow" 
                />
              </div>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between text-[10px] font-black uppercase tracking-widest">
                <span>Student Mode</span>
                <span className="text-brand-amber">36%</span>
              </div>
              <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: '36%' }}
                  transition={{ duration: 1.5, ease: "circOut", delay: 0.2 }}
                  className="h-full bg-brand-amber amber-glow" 
                />
              </div>
            </div>
          </div>
        </section>

        <section className="glass-card p-8 rounded-[2rem] border border-white/5 space-y-6">
           <h3 className="text-xs font-black uppercase tracking-widest text-white/40 pb-4 border-b border-white/5">AI Diagnostics</h3>
           <div className="space-y-4">
             <div className="p-4 bg-white/5 rounded-2xl flex items-center justify-between group cursor-help transition-all hover:bg-white/10">
               <div className="flex items-center gap-4">
                 <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                 <span className="text-[10px] font-bold uppercase tracking-widest">Gemini-3-Flash Engine</span>
               </div>
               <span className="text-[10px] font-mono text-white/20">Operational</span>
             </div>
             <div className="p-4 bg-white/5 rounded-2xl flex items-center justify-between">
               <div className="flex items-center gap-4">
                 <div className="w-2 h-2 rounded-full bg-green-500" />
                 <span className="text-[10px] font-bold uppercase tracking-widest">Database (Firebase)</span>
               </div>
               <span className="text-[10px] font-mono text-white/20">Synchronized</span>
             </div>
             <div className="p-4 bg-brand-cyan/5 border border-brand-cyan/10 rounded-2xl flex items-center justify-center gap-3">
               <Zap className="text-brand-cyan" size={14} />
               <span className="text-[9px] font-black uppercase tracking-[0.3em] text-brand-cyan">Self-Correction Active</span>
             </div>
           </div>
        </section>
      </div>
    </div>
  );
};

// --- Error Boundary ---
interface ErrorBoundaryProps {
  children: React.ReactNode;
}
interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}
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
    console.error("CRITICAL APP CRASH:", error, errorInfo);
  }
  render() {
    // @ts-ignore
    const { hasError, error } = this.state as any;
    if (hasError) {
      return (
        <div className="min-h-screen bg-brand-dark text-white flex flex-col items-center justify-center p-8 text-center">
          <XCircle size={64} className="text-red-500 mb-6" />
          <h1 className="text-3xl font-black mb-4">SYSTEM CRITICAL ERROR</h1>
          <p className="text-white/60 mb-8 max-w-md">The Neural Engine encountered an unrecoverable failure during initialization. This is likely due to missing environment configuration or restricted browser permissions.</p>
          <pre className="p-4 bg-black/40 rounded-lg text-left text-xs font-mono text-brand-cyan mb-8 overflow-auto max-w-full">
            {error?.message}
          </pre>
          <button 
            onClick={() => window.location.reload()}
            className="px-6 py-3 bg-white text-brand-dark font-black uppercase tracking-widest text-sm rounded-full hover:scale-105 transition-transform"
          >
            REBOOT SYSTEM
          </button>
        </div>
      );
    }
    // @ts-ignore
    return (this.props as any).children;
  }
}

// --- Main App Logic ---


export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}

function MainApp() {
  const [showSplash, setShowSplash] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [customGeminiKey, setCustomGeminiKey] = useState<string | null>(localStorage.getItem('MUKHTALIF_GEMINI_KEY'));

  const updateCustomKey = (key: string | null) => {
    if (key) {
      localStorage.setItem('MUKHTALIF_GEMINI_KEY', key);
    } else {
      localStorage.removeItem('MUKHTALIF_GEMINI_KEY');
    }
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
    <>
      <AnimatePresence>
        {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
      </AnimatePresence>

      {!showSplash && (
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
      )}
    </>
  );
}
