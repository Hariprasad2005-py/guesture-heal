PACK 40 - five small, self-contained additions. All NEW files, nothing overwritten (no root package.json).
Unzip into the repo root, then wire in only what you want (each is independent):

1. CameraReadiness  (components/rehab/CameraReadiness.jsx)
   In GameEngine.jsx add state: const [camOk,setCamOk]=useState(isTestMode);
   Before rendering the game: if(!camOk) return <CameraReadiness onReady={()=>setCamOk(true)} />;

2. PainCheckIn + painLog
   Before game: <PainCheckIn phase="before" patientId={patientId} gameId={gameId} onDone={s=>{setPainBefore(s);setPainDone(true)}} />
   After game (in the finish handler): show <PainCheckIn phase="after" before={painBefore} .../>

3. voiceCoach  (utils/voiceCoach.js)
   import {speak,CUES,isVoiceSupported,isVoiceOn,setVoiceOn} from '../utils/voiceCoach';
   Call speak(CUES.higher) / speak(CUES.good) from a game's hit/miss logic; add a toggle button calling setVoiceOn(!isVoiceOn()).

4. trackingQuality  (utils/trackingQuality.js)
   const q = useRef(createQualityMonitor()).current;  // in the game
   In the pose callback: q.push(results.poseLandmarks)
   At session end: attach q.summary() to the report payload (flag: good / fair / poor).

5. exportReport  (utils/exportReport.js)
   Report page: <button onClick={()=>downloadCsv(sessions)}>Export CSV</button> and <button onClick={()=>printReport(sessions,name)}>Print</button>
   sessions = array of {date,game,score,rom,balance,smoothness,tremor,trackingFlag,validPct,painBefore,painAfter}
