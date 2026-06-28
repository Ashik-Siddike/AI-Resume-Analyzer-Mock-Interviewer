'use client';

import React, { useState, useRef } from 'react';
import { 
  Upload, FileText, Brain, Play, Send, 
  RefreshCw, BarChart2, Award, AlertTriangle, 
  Lightbulb, Check, ChevronRight, User, Terminal
} from 'lucide-react';

interface Question {
  id: number;
  text: string;
  category: string;
}

interface ResumeData {
  candidateName: string;
  skills: string[];
  experienceLevel: string;
  targetRole: string;
  questions: Question[];
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface EvaluationResult {
  overallScore: number;
  communicationScore: number;
  technicalScore: number;
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  generalFeedback: string;
}

export default function Home() {
  // Navigation & Flow State
  // Steps: 'upload' | 'parsed' | 'chat' | 'evaluate'
  const [step, setStep] = useState<'upload' | 'parsed' | 'chat' | 'evaluate'>('upload');
  
  // Data States
  const [fileName, setFileName] = useState<string>('');
  const [file, setFile] = useState<File | null>(null);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [resumeData, setResumeData] = useState<ResumeData | null>(null);
  
  // Chat States
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState<number>(0);
  const [answerInput, setAnswerInput] = useState<string>('');
  const [aiResponding, setAiResponding] = useState<boolean>(false);
  
  // Evaluation States
  const [evaluating, setEvaluating] = useState<boolean>(false);
  const [evalResult, setEvalResult] = useState<EvaluationResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // File selection triggers
  const triggerFileSelect = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      if (selectedFile.type !== 'application/pdf') {
        setErrorMessage('Only PDF resumes are supported.');
        return;
      }
      setErrorMessage('');
      setFileName(selectedFile.name);
      setFile(selectedFile);
    }
  };

  // Drag and drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) {
      if (droppedFile.type !== 'application/pdf') {
        setErrorMessage('Only PDF resumes are supported.');
        return;
      }
      setErrorMessage('');
      setFileName(droppedFile.name);
      setFile(droppedFile);
    }
  };

  // Step 1 -> 2: Upload and Analyze Resume
  const analyzeResume = async () => {
    if (!file) return;
    setAnalyzing(true);
    setErrorMessage('');
    
    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/analyze', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();
      if (data.error) {
        throw new Error(data.error);
      }

      setResumeData(data);
      setStep('parsed');
    } catch (error: any) {
      setErrorMessage(error?.message || 'Failed to parse resume. Ensure your API keys are correct.');
    } finally {
      setAnalyzing(false);
    }
  };

  // Step 2 -> 3: Start Interview Session
  const startInterview = async () => {
    if (!resumeData) return;
    setStep('chat');
    setAiResponding(true);

    try {
      const response = await fetch('/api/interview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateName: resumeData.candidateName,
          targetRole: resumeData.targetRole,
          questions: resumeData.questions,
          chatHistory: [],
          currentQuestionIndex: 0
        }),
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error);

      setChatHistory([{ role: 'assistant', text: data.response }]);
    } catch (error: any) {
      setErrorMessage(error?.message || 'Failed to start interview.');
    } finally {
      setAiResponding(false);
    }
  };

  // Submit answer and fetch next question
  const submitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answerInput.trim() || aiResponding || !resumeData) return;

    const userMsg = answerInput.trim();
    const updatedHistory = [...chatHistory, { role: 'user' as const, text: userMsg }];
    setChatHistory(updatedHistory);
    setAnswerInput('');
    setAiResponding(true);

    const nextIdx = currentQuestionIdx + 1;
    setCurrentQuestionIdx(nextIdx);

    try {
      const response = await fetch('/api/interview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateName: resumeData.candidateName,
          targetRole: resumeData.targetRole,
          questions: resumeData.questions,
          chatHistory: updatedHistory,
          currentQuestionIndex: nextIdx
        }),
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error);

      const aiText = data.response;
      setChatHistory(prev => [...prev, { role: 'assistant', text: aiText }]);
      
      // Auto scroll to bottom
      setTimeout(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);

      // Check if interview concluded
      if (aiText.includes('[INTERVIEW_COMPLETE]') || nextIdx >= resumeData.questions.length) {
        evaluateInterview(updatedHistory);
      }
    } catch (error: any) {
      setErrorMessage(error?.message || 'Error sending message.');
      setAiResponding(false);
    }
  };

  // Step 3 -> 4: Evaluate completed transcript
  const evaluateInterview = async (finalHistory: ChatMessage[]) => {
    if (!resumeData) return;
    setAiResponding(false);
    setEvaluating(true);
    setStep('evaluate');

    // Clean complete tag from logs
    const cleanedHistory = finalHistory.map(h => ({
      role: h.role,
      text: h.text.replace('[INTERVIEW_COMPLETE]', '').trim()
    }));

    try {
      const response = await fetch('/api/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateName: resumeData.candidateName,
          targetRole: resumeData.targetRole,
          questions: resumeData.questions,
          chatHistory: cleanedHistory
        }),
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error);

      setEvalResult(data);
    } catch (error: any) {
      setErrorMessage(error?.message || 'Evaluation generation failed.');
    } finally {
      setEvaluating(false);
    }
  };

  const restartApp = () => {
    setStep('upload');
    setFileName('');
    setFile(null);
    setResumeData(null);
    setChatHistory([]);
    setCurrentQuestionIdx(0);
    setEvalResult(null);
    setErrorMessage('');
  };

  return (
    <div className={`relative flex flex-col font-sans ${step === 'upload' ? 'h-screen overflow-hidden' : 'min-h-screen'}`}>
      {/* Visual background glows */}
      <div className="glow-bg glow-indigo"></div>
      <div className="glow-bg glow-cyan"></div>

      {/* Header bar */}
      <header className="border-b border-white/5 py-4 px-6 backdrop-blur-md sticky top-0 z-50 bg-[#07090e]/60">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2 cursor-pointer" onClick={restartApp}>
            <Brain className="h-6 w-6 text-indigo-500" />
            <span className="font-extrabold text-lg tracking-tight">Intervue<span className="text-gradient">AI</span></span>
          </div>
          <a href="https://ashiksiddike.com" target="_blank" className="text-xs text-zinc-400 hover:text-white transition-colors flex items-center gap-1.5 font-mono">
            ashiksiddike.com &rarr;
          </a>
        </div>
      </header>

      <main className="flex-grow max-w-5xl mx-auto w-full px-4 py-8 flex flex-col justify-center">
        {errorMessage && (
          <div className="mb-6 p-4 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex gap-3 items-center">
            <AlertTriangle className="h-5 w-5 text-rose-400 flex-shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* STEP 1: Upload Panel */}
        {step === 'upload' && (
          <div className="max-w-xl mx-auto w-full text-center">
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight mb-4 leading-tight">
              Level Up Your Prep with <span className="text-gradient">IntervueAI</span>
            </h1>
            <p className="text-zinc-400 text-sm sm:text-base mb-8 max-w-md mx-auto">
              Upload your resume PDF. Gemini will generate custom interview questions and conduct a simulated live technical chat.
            </p>

            <div 
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              onClick={triggerFileSelect}
              className={`glass-card glass-card-hover rounded-2xl p-8 border-dashed border-2 cursor-pointer flex flex-col items-center justify-center min-h-[260px] relative overflow-hidden ${file ? 'border-indigo-500/50 bg-indigo-500/5' : 'border-white/10'}`}
            >
              {analyzing && <div className="scan-line"></div>}

              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                accept=".pdf" 
                className="hidden" 
              />

              <div className="p-4 rounded-full bg-white/5 border border-white/5 mb-4 text-indigo-400">
                <Upload className="h-8 w-8" />
              </div>

              {file ? (
                <div>
                  <h3 className="font-bold text-lg text-white truncate max-w-sm mb-1">{fileName}</h3>
                  <p className="text-xs text-zinc-500">PDF Document ready for AI analysis</p>
                </div>
              ) : (
                <div>
                  <h3 className="font-bold text-white mb-2">Drag and drop your resume PDF here</h3>
                  <p className="text-xs text-zinc-500 mb-2">or click to browse files</p>
                  <p className="text-[10px] text-zinc-600">Supports PDF format up to 5MB</p>
                </div>
              )}
            </div>

            <div className="mt-8 flex justify-center">
              <button 
                onClick={analyzeResume}
                disabled={!file || analyzing}
                className="bg-gradient-to-r from-indigo-600 to-cyan-500 hover:from-indigo-700 hover:to-cyan-600 text-white font-semibold px-8 py-3 rounded-xl shadow-lg hover:shadow-indigo-500/20 transform hover:-translate-y-0.5 active:translate-y-0 active:scale-95 transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2"
              >
                {analyzing ? (
                  <>
                    <RefreshCw className="h-5 w-5 animate-spin" />
                    Analyzing CV...
                  </>
                ) : (
                  <>
                    <Play className="h-5 w-5 fill-white" />
                    Analyze Resume & Start
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Profile & Questions Display */}
        {step === 'parsed' && resumeData && (
          <div className="glass-card rounded-2xl p-6 sm:p-8 max-w-2xl mx-auto w-full animate-fade-in">
            <h2 className="text-2xl font-bold mb-6 flex items-center gap-2">
              <Check className="h-5 w-5 text-emerald-500" />
              Resume Successfully Analyzed
            </h2>

            {/* Profile cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
              <div className="p-4 rounded-xl bg-white/3 border border-white/5">
                <span className="text-[10px] text-zinc-500 uppercase tracking-widest block mb-1">Candidate Name</span>
                <span className="font-bold text-white text-base">{resumeData.candidateName}</span>
              </div>
              <div className="p-4 rounded-xl bg-white/3 border border-white/5">
                <span className="text-[10px] text-zinc-500 uppercase tracking-widest block mb-1">Estimated Role / Fit</span>
                <span className="font-bold text-gradient text-base">{resumeData.targetRole}</span>
              </div>
              <div className="p-4 rounded-xl bg-white/3 border border-white/5">
                <span className="text-[10px] text-zinc-500 uppercase tracking-widest block mb-1">Experience Tier</span>
                <span className="font-bold text-white text-base">{resumeData.experienceLevel}</span>
              </div>
              <div className="p-4 rounded-xl bg-white/3 border border-white/5">
                <span className="text-[10px] text-zinc-500 uppercase tracking-widest block mb-1">Extracted Core Skills</span>
                <div className="flex flex-wrap gap-1 mt-1">
                  {resumeData.skills.slice(0, 5).map((s, idx) => (
                    <span key={idx} className="text-[10px] bg-white/5 text-zinc-300 border border-white/5 px-2 py-0.5 rounded">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Generated Questions list */}
            <div className="mb-8">
              <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-400 mb-3">Tailored Interview Questions</h3>
              <div className="space-y-3">
                {resumeData.questions.map((q) => (
                  <div key={q.id} className="flex gap-3 p-3 rounded-lg bg-[#0d1117] border border-white/3">
                    <span className="text-xs font-mono font-bold px-2 py-1 rounded bg-indigo-500/10 text-indigo-400 h-fit">
                      Q{q.id}
                    </span>
                    <div>
                      <p className="text-sm text-zinc-300">{q.text}</p>
                      <span className="text-[9px] uppercase tracking-widest text-zinc-500 block mt-1">{q.category}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-between items-center gap-4 flex-wrap">
              <button 
                onClick={restartApp}
                className="text-sm text-zinc-500 hover:text-white transition-colors"
              >
                Upload another file
              </button>
              <button 
                onClick={startInterview}
                className="bg-gradient-to-r from-indigo-600 to-cyan-500 hover:from-indigo-700 hover:to-cyan-600 text-white font-semibold px-8 py-3 rounded-xl shadow-lg hover:shadow-indigo-500/20 transform hover:-translate-y-0.5 active:translate-y-0 active:scale-95 transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
              >
                Start Interview Session
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Chat Terminal */}
        {step === 'chat' && resumeData && (
          <div className="glass-card rounded-2xl flex flex-col min-h-[500px] max-w-3xl mx-auto w-full overflow-hidden animate-fade-in">
            {/* Terminal Header */}
            <div className="bg-[#0b0f19] px-4 py-3 border-b border-white/5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-indigo-500" />
                <span className="font-mono text-xs font-semibold text-zinc-300">live-interview-console.sh</span>
              </div>
              <div className="text-[10px] text-zinc-500 font-semibold font-mono">
                {currentQuestionIdx < resumeData.questions.length ? (
                  `Question ${currentQuestionIdx + 1} of ${resumeData.questions.length}`
                ) : (
                  'Concluding Interview'
                )}
              </div>
            </div>

            {/* Message Area */}
            <div className="flex-grow p-4 overflow-y-auto space-y-4 max-h-[380px] bg-[#07090e]/80">
              {chatHistory.map((msg, index) => (
                <div key={index} className={`flex gap-3 max-w-[85%] ${msg.role === 'user' ? 'ml-auto flex-row-reverse' : ''}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs border ${msg.role === 'user' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400'}`}>
                    {msg.role === 'user' ? <User className="h-4 w-4" /> : <Brain className="h-4 w-4" />}
                  </div>
                  <div className={`p-3 rounded-xl border text-sm leading-relaxed ${msg.role === 'user' ? 'bg-emerald-500/5 border-emerald-500/10 text-zinc-200' : 'bg-[#0f172a] border-white/5 text-zinc-300'}`}>
                    <p>{msg.text.replace('[INTERVIEW_COMPLETE]', '').trim()}</p>
                  </div>
                </div>
              ))}
              
              {aiResponding && (
                <div className="flex gap-3 max-w-[85%]">
                  <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs border bg-indigo-500/10 border-indigo-500/20 text-indigo-400">
                    <Brain className="h-4 w-4" />
                  </div>
                  <div className="p-3 rounded-xl border bg-[#0f172a] border-white/5 text-zinc-400 text-sm flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-indigo-500 animate-bounce" style={{ animationDelay: '0ms' }}></span>
                    <span className="w-2 h-2 rounded-full bg-indigo-500 animate-bounce" style={{ animationDelay: '150ms' }}></span>
                    <span className="w-2 h-2 rounded-full bg-indigo-500 animate-bounce" style={{ animationDelay: '300ms' }}></span>
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Input Form */}
            <form onSubmit={submitAnswer} className="p-4 border-t border-white/5 bg-[#0b0f19] flex gap-3">
              <input
                type="text"
                value={answerInput}
                onChange={(e) => setAnswerInput(e.target.value)}
                placeholder={aiResponding ? "Please wait..." : "Type your answer here..."}
                disabled={aiResponding}
                className="flex-grow glass-input py-2.5 px-4 font-sans text-sm focus:border-indigo-500/50"
              />
              <button
                type="submit"
                disabled={!answerInput.trim() || aiResponding}
                className="bg-gradient-to-r from-indigo-600 to-cyan-500 hover:from-indigo-700 hover:to-cyan-600 text-white font-semibold px-5 py-2.5 rounded-xl shadow-md hover:shadow-indigo-500/20 transform hover:-translate-y-0.5 active:translate-y-0 active:scale-95 transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        )}

        {/* STEP 4: Evaluation Display */}
        {step === 'evaluate' && (
          <div className="max-w-3xl mx-auto w-full animate-fade-in">
            {evaluating ? (
              <div className="glass-card rounded-2xl p-12 text-center flex flex-col items-center justify-center">
                <RefreshCw className="h-10 w-10 text-indigo-500 animate-spin mb-4" />
                <h2 className="text-xl font-bold text-white mb-2">Analyzing Interview Performance</h2>
                <p className="text-xs text-zinc-500">Gemini is compiling scores, strengths, and areas of improvement...</p>
              </div>
            ) : evalResult ? (
              <div className="glass-card rounded-2xl p-6 sm:p-8 space-y-8">
                <div className="text-center">
                  <span className="badge">Evaluation Complete</span>
                  <h1 className="text-3xl font-extrabold tracking-tight text-white mb-1">Performance Report</h1>
                  <p className="text-xs text-zinc-500">Tailored feedback based on your technical interview</p>
                </div>

                {/* Score meters */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                  {/* Overall Card */}
                  <div className="p-4 rounded-xl border border-white/5 bg-[#0d1117]/80 text-center flex flex-col items-center justify-center relative overflow-hidden">
                    <span className="text-[10px] text-zinc-500 uppercase tracking-widest font-semibold block mb-3">Overall score</span>
                    <div className="text-4xl font-extrabold text-gradient mb-1">{evalResult.overallScore}%</div>
                    <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden mt-2">
                      <div className="h-full bg-gradient-to-right bg-gradient-to-r from-indigo-500 to-cyan-500 rounded-full" style={{ width: `${evalResult.overallScore}%` }}></div>
                    </div>
                  </div>
                  {/* Technical Card */}
                  <div className="p-4 rounded-xl border border-white/5 bg-[#0d1117]/80 text-center flex flex-col items-center justify-center relative overflow-hidden">
                    <span className="text-[10px] text-zinc-500 uppercase tracking-widest font-semibold block mb-3">Technical accuracy</span>
                    <div className="text-4xl font-extrabold text-cyan-400 mb-1">{evalResult.technicalScore}%</div>
                    <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden mt-2">
                      <div className="h-full bg-cyan-500 rounded-full" style={{ width: `${evalResult.technicalScore}%` }}></div>
                    </div>
                  </div>
                  {/* Communication Card */}
                  <div className="p-4 rounded-xl border border-white/5 bg-[#0d1117]/80 text-center flex flex-col items-center justify-center relative overflow-hidden">
                    <span className="text-[10px] text-zinc-500 uppercase tracking-widest font-semibold block mb-3">Communication skill</span>
                    <div className="text-4xl font-extrabold text-indigo-400 mb-1">{evalResult.communicationScore}%</div>
                    <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden mt-2">
                      <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${evalResult.communicationScore}%` }}></div>
                    </div>
                  </div>
                </div>

                {/* General Feedback */}
                <div className="p-5 rounded-xl border border-white/5 bg-[#0d1117]/40 leading-relaxed text-sm text-zinc-300">
                  <h3 className="font-bold text-white text-base mb-2">Evaluator Summary</h3>
                  <p>{evalResult.generalFeedback}</p>
                </div>

                {/* Details list */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Strengths */}
                  <div className="p-5 rounded-xl border border-white/5 bg-emerald-500/[0.02]">
                    <h4 className="text-sm font-bold text-emerald-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                      <Award className="h-4 w-4" />
                      Key Strengths
                    </h4>
                    <ul className="space-y-3">
                      {evalResult.strengths.map((str, idx) => (
                        <li key={idx} className="text-sm text-zinc-300 flex items-start gap-2">
                          <Check className="h-4 w-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                          <span>{str}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Weaknesses */}
                  <div className="p-5 rounded-xl border border-white/5 bg-rose-500/[0.02]">
                    <h4 className="text-sm font-bold text-rose-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4" />
                      Areas of Improvement
                    </h4>
                    <ul className="space-y-3">
                      {evalResult.weaknesses.map((wk, idx) => (
                        <li key={idx} className="text-sm text-zinc-300 flex items-start gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 flex-shrink-0 mt-2"></span>
                          <span>{wk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Recommendations */}
                <div className="p-5 rounded-xl border border-white/5 bg-[#0d1117]/80">
                  <h4 className="text-sm font-bold text-indigo-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                    <Lightbulb className="h-4 w-4" />
                    Actionable Recommendations
                  </h4>
                  <ul className="space-y-3">
                    {evalResult.recommendations.map((rec, idx) => (
                      <li key={idx} className="text-sm text-zinc-300 flex items-start gap-2">
                        <ChevronRight className="h-4 w-4 text-indigo-500 flex-shrink-0 mt-0.5" />
                        <span>{rec}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex justify-center">
                  <button 
                    onClick={restartApp}
                    className="bg-gradient-to-r from-indigo-600 to-cyan-500 hover:from-indigo-700 hover:to-cyan-600 text-white font-semibold px-8 py-3 rounded-xl shadow-lg hover:shadow-indigo-500/20 transform hover:-translate-y-0.5 active:translate-y-0 active:scale-95 transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="h-4 w-4" />
                    Restart - Load New CV
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-center py-12">
                <p className="text-zinc-500">Something went wrong with the evaluation.</p>
                <button onClick={restartApp} className="bg-white/5 border border-white/10 hover:bg-white/10 text-white font-semibold px-6 py-2.5 rounded-xl transition-all duration-200 cursor-pointer mt-4">Start Over</button>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className={`py-4 px-6 text-center border-t border-white/5 text-xs text-zinc-600 bg-[#07090e]/40 ${step === 'upload' ? 'mt-4' : 'mt-12'}`}>
        <p>&copy; 2026 IntervueAI. All Rights Reserved.</p>
      </footer>
    </div>
  );
}
