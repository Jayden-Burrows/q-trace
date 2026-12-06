// Turning a VirusTotal report into something the app can show.
//   verdict.ts  the verdict / threat-type rules and their wording
//   view.ts     raw VirusTotal report -> ReportView
//   text.ts     overview sentence and the plain-text Safe Browsing report
export * from "./text";
export * from "./verdict";
export * from "./view";
