document.addEventListener('DOMContentLoaded', () => {
    // Elements
    const alertScreen = document.getElementById('alert-screen');
    const videoScreen = document.getElementById('video-screen');
    const flashOverlay = document.getElementById('flash-overlay');
    const openBtn = document.getElementById('open-btn');
    const closeBtn = document.getElementById('close-btn');
    
    const video = document.getElementById('news-video');
    const videoLoading = document.getElementById('video-loading');
    const playPauseBtn = document.getElementById('play-pause-btn');
    const muteBtn = document.getElementById('mute-btn');
    const fullscreenBtn = document.getElementById('fullscreen-btn');
    
    const iconPlay = playPauseBtn.querySelector('.icon-play');
    const iconPause = playPauseBtn.querySelector('.icon-pause');
    const iconUnmuted = muteBtn.querySelector('.icon-unmuted');
    const iconMuted = muteBtn.querySelector('.icon-muted');
    
    const progressContainer = document.querySelector('.progress-container');
    const progressFilled = document.querySelector('.progress-filled');
    const currentTimeText = document.getElementById('current-time');
    const durationTimeText = document.getElementById('duration-time');
    const videoControlsOverlay = document.querySelector('.video-controls-overlay');

    let controlsTimeout;
    
    // Play transition sound (Web Audio API - Synthesized sound effect)
    function playTransitionSound() {
        try {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (!AudioContext) return;
            const ctx = new AudioContext();
            
            // Create audio nodes
            const osc = ctx.createOscillator();
            const noise = ctx.createBufferSource();
            const filter = ctx.createBiquadFilter();
            const gain = ctx.createGain();
            
            // Filter configuration for a deep sweep
            filter.type = 'lowpass';
            filter.Q.setValueAtTime(6, ctx.currentTime);
            filter.frequency.setValueAtTime(120, ctx.currentTime);
            filter.frequency.exponentialRampToValueAtTime(1400, ctx.currentTime + 0.12);
            filter.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.7);
            
            // Oscillator sweep
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(55, ctx.currentTime); // Low A note
            osc.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 0.1);
            osc.frequency.exponentialRampToValueAtTime(30, ctx.currentTime + 0.8);
            
            // White noise buffer for "whoosh" sound
            const bufferSize = ctx.sampleRate * 1.0;
            const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) {
                data[i] = Math.random() * 2 - 1;
            }
            noise.buffer = buffer;
            
            // Connect oscillator & noise to filter
            osc.connect(filter);
            
            const noiseFilter = ctx.createBiquadFilter();
            noiseFilter.type = 'bandpass';
            noiseFilter.frequency.setValueAtTime(400, ctx.currentTime);
            noiseFilter.frequency.exponentialRampToValueAtTime(100, ctx.currentTime + 0.6);
            
            const noiseGain = ctx.createGain();
            noiseGain.gain.setValueAtTime(0.08, ctx.currentTime);
            noiseGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
            
            noise.connect(noiseFilter);
            noiseFilter.connect(noiseGain);
            noiseGain.connect(gain);
            
            filter.connect(gain);
            gain.connect(ctx.destination);
            
            // Main volume envelope (swell & fade)
            gain.gain.setValueAtTime(0.001, ctx.currentTime);
            gain.gain.linearRampToValueAtTime(0.4, ctx.currentTime + 0.1);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
            
            // Start sounds
            osc.start(ctx.currentTime);
            noise.start(ctx.currentTime);
            
            // Stop sound
            osc.stop(ctx.currentTime + 0.8);
            noise.stop(ctx.currentTime + 0.8);
        } catch (e) {
            console.warn('Som de transição falhou em iniciar:', e);
        }
    }

    // Transition from Alert Screen to Video Screen
    openBtn.addEventListener('click', () => {
        // 1. Play synthesized cinematic transition sweep
        playTransitionSound();

        // 2. Trigger white camera flash effect
        flashOverlay.classList.remove('flash-active');
        void flashOverlay.offsetWidth; // Reflow to restart animation
        flashOverlay.classList.add('flash-active');

        // 3. Switch screens mid-flash (after 150ms)
        setTimeout(() => {
            alertScreen.classList.remove('active');
            videoScreen.classList.add('active');
            
            // Unmute initially to allow dramatic volume (already verified user interaction)
            video.muted = false;
            updateMuteIcons();
            
            // 4. Play video
            video.play()
                .then(() => {
                    console.log('Video playing automatically.');
                })
                .catch(err => {
                    console.warn('Autoplay blocked or video error, showing loader:', err);
                    // Standard fallback: try muted play if browser is strict
                    video.muted = true;
                    updateMuteIcons();
                    video.play().catch(e => console.error('Tentar com som mutado também falhou:', e));
                });
        }, 150);
    });

    // Return to Alert Screen
    closeBtn.addEventListener('click', () => {
        video.pause();
        video.currentTime = 0;
        
        // Simple back transition
        videoScreen.classList.remove('active');
        alertScreen.classList.add('active');
    });

    // Custom Video Controls & Events
    
    // Toggle Play/Pause
    function togglePlay() {
        if (video.paused || video.ended) {
            video.play().catch(e => console.error('Erro ao reproduzir:', e));
        } else {
            video.pause();
        }
    }

    playPauseBtn.addEventListener('click', togglePlay);
    video.addEventListener('click', togglePlay);

    video.addEventListener('play', () => {
        iconPlay.classList.add('hidden');
        iconPause.classList.remove('hidden');
        videoLoading.style.opacity = '0';
    });

    video.addEventListener('pause', () => {
        iconPlay.classList.remove('hidden');
        iconPause.classList.add('hidden');
        showControls(); // Hold controls visible while paused
    });

    // Loading / Buffer States
    video.addEventListener('waiting', () => {
        videoLoading.style.opacity = '1';
    });

    video.addEventListener('playing', () => {
        videoLoading.style.opacity = '0';
    });

    // Time Formatting
    function formatTime(seconds) {
        if (isNaN(seconds) || seconds === Infinity) return '0:00';
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    }

    // Update Progress and Timer
    video.addEventListener('timeupdate', () => {
        const percent = (video.currentTime / video.duration) * 100;
        progressFilled.style.width = `${percent}%`;
        currentTimeText.textContent = formatTime(video.currentTime);
    });

    function updateDuration() {
        durationTimeText.textContent = formatTime(video.duration);
    }

    video.addEventListener('loadedmetadata', () => {
        updateDuration();
        videoLoading.style.opacity = '0'; // Metadata loaded, ready
    });

    video.addEventListener('durationchange', updateDuration);

    if (video.readyState >= 1) {
        updateDuration();
        videoLoading.style.opacity = '0';
    }

    // Progress bar scrubbing
    function scrub(e) {
        const rect = progressContainer.getBoundingClientRect();
        const scrubTime = ((e.clientX - rect.left) / rect.width) * video.duration;
        video.currentTime = scrubTime;
    }

    let isScrubbing = false;
    progressContainer.addEventListener('mousedown', (e) => {
        isScrubbing = true;
        scrub(e);
    });
    window.addEventListener('mousemove', (e) => {
        if (isScrubbing) scrub(e);
    });
    window.addEventListener('mouseup', () => {
        isScrubbing = false;
    });

    // Mute/Unmute
    function updateMuteIcons() {
        if (video.muted) {
            iconUnmuted.classList.add('hidden');
            iconMuted.classList.remove('hidden');
        } else {
            iconUnmuted.classList.remove('hidden');
            iconMuted.classList.add('hidden');
        }
    }

    muteBtn.addEventListener('click', () => {
        video.muted = !video.muted;
        updateMuteIcons();
    });

    // Fullscreen Mode
    fullscreenBtn.addEventListener('click', () => {
        if (!document.fullscreenElement) {
            videoScreen.requestFullscreen().catch(err => {
                console.error(`Erro ao ativar Fullscreen: ${err.message}`);
            });
        } else {
            document.exitFullscreen();
        }
    });

    // Handle show/hide controls overlay on mouse movement
    function showControls() {
        videoControlsOverlay.classList.add('visible');
        document.body.style.cursor = 'default';
        
        clearTimeout(controlsTimeout);
        if (!video.paused) {
            controlsTimeout = setTimeout(() => {
                videoControlsOverlay.classList.remove('visible');
                document.body.style.cursor = 'none';
            }, 2500);
        }
    }

    videoScreen.addEventListener('mousemove', showControls);
    videoScreen.addEventListener('touchstart', showControls);

    // Initial setups
    updateMuteIcons();
});
