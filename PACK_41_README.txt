PACK 41 - Research analytics (new files only)
utils/researchMetrics.js           pure math: heatmap+coverage, normalised jerk, speed peaks, DFT tremor band,
                                   rep amplitudes, fatigue regression, symmetry index, Fitts throughput
components/research/ResearchInsights.jsx   dashboard (SVG, no chart lib)

Use:   <ResearchInsights pts={trajectory} left={romL} right={romR} title="CloudReach" />
       trajectory = [{t: seconds, x: 0..1, y: 0..1}] of the wrist (you already log this in the research CSVs / [MP-PIPELINE])
Capture in a game: const buf = useRef([]);  in pose callback: buf.current.push({t: performance.now()/1000, x: wrist.x, y: wrist.y});
Quick preview with no game data:  import {demoTrajectory} from '../utils/researchMetrics';  pts={demoTrajectory()}

UPDATE: analyseSession() now smooths the trajectory first (zero-lag One Euro filter, forward+backward) so landmark jitter
does not inflate jerk/speed-peaks. The tremor spectrum deliberately uses the UNSMOOTHED signal.
Noise floor check: record ~5 s with the hand held still, then  noiseFloor(stillPts) -> {rawRms, smoothedRms}.
