"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Compass,
  Gamepad2,
  Globe,
  Download,
  ExternalLink,
  Copy,
  Check,
  Monitor,
  Wifi,
  ShieldCheck,
  Radio,
} from 'lucide-react';

export default function SetupGuidePage() {
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [padMode, setPadMode] = useState<'6btn' | '3btn'>('6btn');

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(id);
    setTimeout(() => setCopiedText(null), 2500);
  };

  return (
    <div className="min-h-screen bg-[#f4f1ea] text-black font-serif -mx-2 sm:-mx-4 md:-mx-6 -mt-3 sm:-mt-6">
      {/* Compact Header Banner */}
      <div className="bg-[#121624] text-white border-b-2 border-black px-4 sm:px-8 py-5 text-center">
        <div className="max-w-6xl mx-auto">
          <span className="bg-amber-500 text-black font-mono text-[10px] font-black uppercase px-2.5 py-0.5 tracking-widest inline-block mb-1.5">
            Official Technical Manual &amp; Netplay Protocol
          </span>
          <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight text-amber-400 font-serif">
            NHL95 League Setup Guide
          </h1>
          <p className="text-[11px] sm:text-xs font-mono text-slate-300 uppercase tracking-widest mt-1">
            RetroArch &bull; Genesis Plus GX &bull; Port 55435 &bull; 60 FPS Netplay
          </p>
        </div>
      </div>

      {/* 3-Column Setup Grid */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">

          {/* ============================================================== */}
          {/* COLUMN 1: OVERVIEW                                             */}
          {/* ============================================================== */}
          <section className="border border-black/25 bg-white p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2 border-b-2 border-black pb-2.5">
              <div className="flex items-center gap-2">
                <Compass className="w-5 h-5 text-amber-600 shrink-0" />
                <h2 className="text-lg font-black uppercase tracking-tight">1. Overview</h2>
              </div>
              <Link
                href="/roms"
                className="bg-black hover:bg-amber-600 text-white font-mono font-bold text-[10px] uppercase px-2.5 py-1.5 transition-colors flex items-center gap-1 shrink-0"
              >
                <Download className="w-3 h-3" /> League ROMs
              </Link>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  num: '01',
                  title: 'Install RetroArch',
                  desc: 'Download RetroArch 64-bit and install the Genesis Plus GX core for 60 FPS Netplay.',
                },
                {
                  num: '02',
                  title: 'Map 6-Button Pad',
                  desc: 'Configure Manual Goalie toggle (Y button) and Speed Burst (A button).',
                },
                {
                  num: '03',
                  title: 'Open Port 55435',
                  desc: 'Allow RetroArch through Windows Firewall and forward UDP port 55435.',
                },
                {
                  num: '04',
                  title: 'Play on Discord',
                  desc: 'Share your IP in #match-making, play your game, and upload the .state file.',
                },
              ].map((step) => (
                <div key={step.num} className="border border-black/15 p-3 bg-[#fdfaf5] flex gap-2.5">
                  <span className="font-mono text-base font-black text-amber-600 leading-none shrink-0">
                    {step.num}
                  </span>
                  <div>
                    <h3 className="font-black text-xs uppercase">{step.title}</h3>
                    <p className="font-sans text-[11px] text-slate-700 mt-0.5 leading-snug">{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-black/15 pt-3 space-y-2 text-[11px] font-sans">
              <h3 className="font-mono font-black text-[11px] uppercase tracking-wider text-slate-900">
                Hardware &amp; Connection Standards
              </h3>
              <div className="border border-neutral-200 p-2.5 bg-neutral-50">
                <div className="font-bold uppercase text-slate-900 mb-0.5 flex items-center gap-1.5 font-mono text-[10px]">
                  <Monitor className="w-3.5 h-3.5 text-amber-600" /> Platform &amp; OS
                </div>
                <p className="text-slate-700">
                  Windows 10/11, macOS, Linux, or Steam Deck sustaining 60.000 FPS.
                </p>
              </div>
              <div className="border border-neutral-200 p-2.5 bg-neutral-50">
                <div className="font-bold uppercase text-slate-900 mb-0.5 flex items-center gap-1.5 font-mono text-[10px]">
                  <Wifi className="w-3.5 h-3.5 text-amber-600" /> Ethernet Recommended
                </div>
                <p className="text-slate-700">
                  Direct LAN cable strongly recommended; Wi-Fi jitter causes Netplay lag.
                </p>
              </div>
              <div className="border border-neutral-200 p-2.5 bg-neutral-50">
                <div className="font-bold uppercase text-slate-900 mb-0.5 flex items-center gap-1.5 font-mono text-[10px]">
                  <Gamepad2 className="w-3.5 h-3.5 text-amber-600" /> 6-Button Controller
                </div>
                <p className="text-slate-700">
                  USB Sega Genesis 6-button pad (Retro-Bit), 8BitDo, Xbox, or PlayStation.
                </p>
              </div>
            </div>
          </section>

          {/* ============================================================== */}
          {/* COLUMN 2: RETROARCH SETUP                                      */}
          {/* ============================================================== */}
          <section className="border border-black/25 bg-white p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 border-b-2 border-black pb-2.5">
              <Gamepad2 className="w-5 h-5 text-amber-600 shrink-0" />
              <h2 className="text-lg font-black uppercase tracking-tight">2. RetroArch Setup</h2>
            </div>

            <div className="border-l-4 border-amber-500 pl-3 space-y-1.5">
              <span className="font-mono text-[10px] font-black text-amber-700 uppercase tracking-widest">
                Step 1 &bull; Install RetroArch
              </span>
              <p className="font-sans text-xs text-slate-700 leading-snug">
                Download the standard 64-bit RetroArch build for your OS:
              </p>
              <a
                href="https://www.retroarch.com/?page=platforms"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold bg-black text-white px-2.5 py-1.5 hover:bg-neutral-800"
              >
                RetroArch Downloads <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="border-l-4 border-amber-500 pl-3 space-y-1.5">
              <span className="font-mono text-[10px] font-black text-amber-700 uppercase tracking-widest">
                Step 2 &bull; Genesis Plus GX Core
              </span>
              <div className="bg-neutral-900 text-amber-400 p-2.5 font-mono text-[11px] leading-snug">
                Main Menu &rarr; Online Updater &rarr; Core Downloader &rarr; Sega - MS/MD/CD/32X (Genesis Plus GX)
              </div>
              <p className="font-sans text-[11px] text-slate-600 italic">
                Both players must use the same core version to avoid Netplay desyncs.
              </p>
            </div>

            <div className="border-l-4 border-amber-500 pl-3 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-mono text-[10px] font-black text-amber-700 uppercase tracking-widest">
                  Step 3 &bull; Controller Bindings
                </span>
                <div className="inline-flex border border-black font-mono text-[10px] font-black uppercase">
                  <button
                    type="button"
                    onClick={() => setPadMode('6btn')}
                    className={`px-2 py-0.5 cursor-pointer transition ${
                      padMode === '6btn' ? 'bg-black text-amber-400' : 'bg-white text-black hover:bg-neutral-100'
                    }`}
                  >
                    6-Button
                  </button>
                  <button
                    type="button"
                    onClick={() => setPadMode('3btn')}
                    className={`px-2 py-0.5 border-l border-black cursor-pointer transition ${
                      padMode === '3btn' ? 'bg-black text-amber-400' : 'bg-white text-black hover:bg-neutral-100'
                    }`}
                  >
                    3-Button
                  </button>
                </div>
              </div>
              <p className="font-sans text-[11px] text-slate-700">
                Set Port 1 device type to{' '}
                <strong>{padMode === '6btn' ? '6-Button Genesis Pad' : '3-Button Genesis Pad'}</strong>:
              </p>
              <table className="w-full text-[11px] font-sans border border-black text-left">
                <thead className="bg-black text-white uppercase font-mono text-[10px]">
                  <tr>
                    <th className="p-1.5">Btn</th>
                    <th className="p-1.5">Hockey Action</th>
                    <th className="p-1.5">Xbox / PS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  <tr>
                    <td className="p-1.5 font-mono font-black text-red-700">B</td>
                    <td className="p-1.5 font-bold">Shoot / Poke / Hook</td>
                    <td className="p-1.5 font-mono">X / Square</td>
                  </tr>
                  <tr className="bg-neutral-50">
                    <td className="p-1.5 font-mono font-black text-blue-700">C</td>
                    <td className="p-1.5 font-bold">Pass / Switch / Check</td>
                    <td className="p-1.5 font-mono">A / Cross</td>
                  </tr>
                  <tr>
                    <td className="p-1.5 font-mono font-black text-green-700">A</td>
                    <td className="p-1.5 font-bold">Speed Burst / Line</td>
                    <td className="p-1.5 font-mono">B / Circle</td>
                  </tr>
                  {padMode === '6btn' && (
                    <tr className="bg-amber-50">
                      <td className="p-1.5 font-mono font-black text-amber-800">Y</td>
                      <td className="p-1.5 font-black text-amber-900">Manual Goalie</td>
                      <td className="p-1.5 font-mono">Y / Triangle</td>
                    </tr>
                  )}
                  <tr>
                    <td className="p-1.5 font-mono font-bold">Start</td>
                    <td className="p-1.5">Pause / Menu</td>
                    <td className="p-1.5 font-mono">Menu / Opt</td>
                  </tr>
                </tbody>
              </table>
              {padMode === '3btn' && (
                <p className="font-sans text-[10px] text-slate-600 italic">
                  3-Button mode uses B, C, A, and Start (no dedicated Y Manual Goalie button).
                </p>
              )}
            </div>

            <div className="border-l-4 border-amber-500 pl-3 space-y-1">
              <span className="font-mono text-[10px] font-black text-amber-700 uppercase tracking-widest">
                Step 4 &bull; Low-Latency Tuning
              </span>
              <ul className="list-disc pl-4 font-sans text-[11px] text-slate-700 space-y-1">
                <li><strong>Video &rarr; Sync:</strong> VSync <span className="font-mono font-bold text-green-700">ON</span>, Hard GPU Sync <span className="font-mono font-bold">0</span>.</li>
                <li><strong>Audio &rarr; Output:</strong> WASAPI (Win) / CoreAudio (Mac), <span className="font-mono font-bold">64 ms</span> latency.</li>
                <li><strong>Latency:</strong> Frame Delay <span className="font-mono font-bold">0–1 ms</span>.</li>
              </ul>
            </div>
          </section>

          {/* ============================================================== */}
          {/* COLUMN 3: NETPLAY & FIREWALL                                   */}
          {/* ============================================================== */}
          <section className="border border-black/25 bg-white p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 border-b-2 border-black pb-2.5">
              <Globe className="w-5 h-5 text-amber-600 shrink-0" />
              <h2 className="text-lg font-black uppercase tracking-tight">3. Netplay &amp; Firewall</h2>
            </div>

            <div className="border border-black/20 p-3 bg-[#fdfaf5]">
              <div className="flex items-center gap-1.5 font-mono font-black text-xs uppercase text-red-900 border-b border-black/15 pb-1.5 mb-2">
                <Radio className="w-3.5 h-3.5" /> Hosting a Game
              </div>
              <ol className="list-decimal pl-4 font-sans text-[11px] text-slate-800 space-y-1">
                <li>Load the official season ROM with Genesis Plus GX.</li>
                <li>Open Quick Menu (<code className="bg-black/10 px-1 font-mono font-bold">F1</code>).</li>
                <li>Select <strong>Netplay &rarr; Host &rarr; Start Netplay Host</strong>.</li>
                <li>Share your Public IP with your opponent in Discord.</li>
                <li>Set <strong>Netplay Delay Frames</strong> to <span className="font-mono font-bold">0</span> (or 1 cross-country).</li>
              </ol>
            </div>

            <div className="border border-black/20 p-3 bg-[#fdfaf5]">
              <div className="flex items-center gap-1.5 font-mono font-black text-xs uppercase text-blue-900 border-b border-black/15 pb-1.5 mb-2">
                <Globe className="w-3.5 h-3.5" /> Joining a Host
              </div>
              <ol className="list-decimal pl-4 font-sans text-[11px] text-slate-800 space-y-1">
                <li>Confirm you have the exact same ROM and core version.</li>
                <li>Go to <strong>Main Menu &rarr; Netplay &rarr; Connect to Netplay Host</strong>.</li>
                <li>Enter the Host&apos;s Public IP and Port <code className="bg-black/10 px-1 font-mono font-bold">55435</code>.</li>
                <li>Connect into Player 2 and test a faceoff for smooth input.</li>
              </ol>
            </div>

            <div className="border border-amber-500 bg-amber-50/60 p-3 space-y-2">
              <div className="flex items-center gap-1.5 font-mono text-xs font-black text-amber-900 uppercase">
                <ShieldCheck className="w-4 h-4 text-amber-700" /> UDP Port 55435
              </div>
              <p className="font-sans text-[11px] text-slate-800 leading-snug">
                Forward <strong>UDP Port 55435</strong> on your router and allow RetroArch through Windows Defender Firewall.
              </p>
              <div className="bg-neutral-900 text-amber-300 p-2 font-mono text-[11px] flex justify-between items-center gap-2">
                <span className="truncate">Port: 55435 | UDP | retroarch.exe</span>
                <button
                  onClick={() => copyToClipboard('55435', 'port')}
                  className="flex items-center gap-1 text-[10px] bg-amber-500 text-black px-2 py-0.5 font-bold hover:bg-amber-400 cursor-pointer shrink-0"
                >
                  {copiedText === 'port' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedText === 'port' ? 'COPIED' : 'COPY'}
                </button>
              </div>
            </div>

            <div className="bg-neutral-100 border border-neutral-300 p-2.5 font-mono text-[10px] text-neutral-800 leading-snug">
              <strong>Windows Firewall Quick Fix:</strong> Control Panel &rarr; Windows Defender Firewall &rarr; Allow an app &rarr; Check <strong>RetroArch</strong> for both <strong>Private</strong> and <strong>Public</strong>.
            </div>
          </section>

        </div>
      </div>
    </div>
  );
}
