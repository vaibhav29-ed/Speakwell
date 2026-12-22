# Speakwell launch film

The Speakwell composition runs for 3,300 frames at 60 fps, 1920 x 1080. Run npm install in this directory, then npm run studio to edit, npm run check to type-check, or npm run render for the complete MP4. The standard Remotion CLI requires a local compatible browser. All media is included in public.

Film.tsx contains the eight scenes. The starts array gives word offsets in frames from frame 1070. The supplied text is animated without voice audio. To add narration, place a recording in public, add an Html5Audio sequence in Film at frame 1070, and align starts with the recording.

The UI captures use Speakwell's Notebook component with production CSS and disposable sample data. The active recorder and transcript are animated reconstructions. The app assets include mark.svg and Geist. Lucide supplies the line icons. The music and effects were synthesized for this film. To regenerate score.wav run python score.py with NumPy installed.

The delivered export used a local Remotion Player frame renderer and FFmpeg because network access including loopback was unavailable. The normal Studio and CLI workflow above requires a complete npm install.
