"""Build Riftburn's computer radio sprite with FFmpeg (flite and libmp3lame), NumPy and SciPy.

Run python3 score/radio.py from the game directory. The synthesizer is only
needed for rebuilding. No voices, sound fonts or synthesis libraries ship.
"""
from pathlib import Path
import json
import subprocess

import numpy as np
import scipy.ndimage as nd
import scipy.signal as signal


CALLS = {
    'night': 'Night flight systems online. Destroy three uplinks.',
    'ice': 'Sync the gates. Follow the tunnel lights.',
    'lava': 'Both coolant plants must go.',
    'open': 'Vault access granted. Follow the blue lights down.',
    'cave': 'Below the surface. Destroy the core.',
    'escape': 'Core offline. Climb through the exit shaft.',
    'space': 'Atmosphere cleared. Carrier in range.',
    'climb': 'Climb above the clouds. Intercept the carrier.',
    'low': 'Shields critical.',
    'hull': 'Hull breach. Find a repair pad.',
    'repair': 'Repairs complete.',
    'hostile': 'Ground contacts. Watch your altitude.',
    'carrier': 'Carrier inbound.',
    'return': 'Entering atmosphere.',
    'success': 'Sector secure.',
    'defeat': 'Signal lost.',
    'wave': 'Reinforcements detected.',
    'system': 'Flight computer online.',
    'reactor': 'Reactor exposed.',
    'approach': 'Approaching orbit.',
    'avoid': 'Incoming fire.',
    'lock': 'Target acquired.',
}
RATE = 24000
TAU = 2*np.pi
RNG = np.random.default_rng(60571)


def count(seconds):
    return round(RATE*seconds)


def silence(seconds):
    return np.zeros(count(seconds))


def synthesize(phrase):
    source = "flite=text='" + phrase + "':voice=slt"
    pcm = subprocess.check_output(['ffmpeg', '-loglevel', 'error', '-f', 'lavfi',
                                   '-i', source, '-ar', str(RATE), '-ac', '1',
                                   '-f', 'f32le', '-'])
    x = np.frombuffer(pcm, dtype='<f4').astype(float)
    # Keep the breathing space between the two clauses on mission lines.
    active = np.flatnonzero(np.abs(x) > .002)
    x = x[max(0, active[0]-count(.022)):active[-1]+count(.035)]
    return x


def band(x, lo, hi):
    return signal.sosfilt(signal.butter(2, [lo,hi], btype='bandpass', fs=RATE, output='sos'),x)


def delayed(x, t):
    return np.pad(x, (count(t), 0))[:len(x)]


def ping(alarm):
    t = np.arange(count(.090))/RATE
    a, b = (1220,830) if alarm else (930,1395)
    p = TAU*(a*t+(b-a)*np.maximum(t-.036,0))
    return (.095*np.sin(p)+.015*np.sin(2*p))*np.sin(np.pi*t/t[-1])**2


def radio(key, caption):
    # Small pauses improve consonant boundaries on the SLT synthesizer.
    reading = {
        'wave': 'Reinforcements, detected.',
        'open': 'Vault. Access granted. Follow the blue lights down.',
        'ice': 'Sync the gates. Follow the tunnel, lights.',
    }
    speech = synthesize(reading.get(key, caption))
    x = band(speech,180,6550)
    x += .48*band(speech, 1510, 4050)
    # Slow envelope control preserves short consonants in a busy mix.
    env = np.sqrt(np.maximum(0, nd.uniform_filter1d(x*x, count(.072))))
    x *= (.078/(env+.012))**.65
    x *= .203/np.sqrt(np.mean(x*x))
    x = np.pad(x,(0,count(.17)))

    # Inharmonic sidebands give the computer voice a glassy edge. Preserve
    # a strong center signal so consonants survive on a small phone speaker.
    analytic = signal.hilbert(x)
    t = np.arange(len(x))/RATE
    lower = np.real(analytic*np.exp(-1j*TAU*22*t))
    upper = np.real(analytic*np.exp(1j*TAU*12.5*t))
    dry = x
    wet = .26*delayed(lower,.016)+.17*delayed(upper,.008)
    y = dry+wet+.125*delayed(dry,.049)+.063*delayed(lower,.102)
    y = .84*np.tanh(1.4*y)
    y = .76*y + .35*band(y,270,4110)
    y *= .209/np.sqrt(np.mean(y[:len(speech)]**2))
    y = .91*np.tanh(y*1.19)
    y = np.concatenate([ping(key in ('defeat','low','hull','avoid')),y])
    # Low-level keying noise on both ends of the transmission.
    t = np.arange(len(y))/RATE
    noise = band(RNG.normal(size=len(y)),800,4900)
    y += noise*(.002+.037*np.exp(-t*90)+.024*np.exp(-np.abs(t[-1]-.035-t)*120))
    y *= np.clip(t/.003,0,1)*np.clip((t[-1]-t)/.018,0,1)
    return y


def write_sprite(out):
    lines, blocks = {}, []
    start = 0
    for key, caption in CALLS.items():
        sample = radio(key,caption)
        # Add padding inside each cut, plus a gap outside. Decoders exposing
        # encoder delay can still play every call without bleeding across cuts.
        block = np.concatenate([silence(.132),sample,silence(.155)])
        lines[key] = [round(start/RATE,5),round(len(block)/RATE,5),caption]
        gap = silence(.060)
        blocks.extend([block,gap])
        start += len(block)+len(gap)
    raw = np.concatenate(blocks).astype('<f4')
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','f32le','-ar',str(RATE),
                    '-ac','1','-i','-','-codec:a','libmp3lame','-b:a','80k',
                    '-metadata','title=Riftburn flight computer',
                    str(out/'radio.mp3')],input=raw.tobytes(),check=True)
    entries = ['  '+key+': '+json.dumps(val) for key,val in lines.items()]
    source = '// [start in seconds, duration in seconds, caption]  •  score/radio.py\n'
    source += 'export const lines = {\n'+',\n'.join(entries)+'\n}\n'
    (out/'lines.js').write_text(source, encoding='utf8')


if __name__ == '__main__':
    write_sprite(Path(__file__).resolve().parents[1]/'dist')
