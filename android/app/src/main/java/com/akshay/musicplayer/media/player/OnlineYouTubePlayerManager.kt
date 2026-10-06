package com.akshay.musicplayer.media.player

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import com.pierfrancescosoffritti.androidyoutubeplayer.core.player.PlayerConstants
import com.pierfrancescosoffritti.androidyoutubeplayer.core.player.YouTubePlayer
import com.pierfrancescosoffritti.androidyoutubeplayer.core.player.listeners.AbstractYouTubePlayerListener
import com.pierfrancescosoffritti.androidyoutubeplayer.core.player.options.IFramePlayerOptions
import com.pierfrancescosoffritti.androidyoutubeplayer.core.player.views.YouTubePlayerView

class OnlineYouTubePlayerManager(private val context: Context) {

    companion object {
        private const val TAG = "NUCLEAR_YT_PLAYER"
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    var playerView: YouTubePlayerView? = null
        private set
    private var activePlayer: YouTubePlayer? = null
    private var isReady = false
    private var pendingVideoId: String? = null
    private var pendingStartSeconds: Float = 0f
    private var pendingCueOnly: Boolean = false
    private var isLoadingNewVideo = false
    private var isUserPaused: Boolean = false
    private var autoResumeRetries: Int = 0
    private var lastPlayingTimestamp: Long = 0L
    private val MAX_AUTO_RESUME_RETRIES = 5

    var isBuffering: Boolean = false
        private set

    var currentLoadedFraction: Float = 0f
        private set

    var currentVideoId: String? = null
        private set

    var isPlaying: Boolean = false
        private set

    var durationMs: Long = 0L
        private set

    var currentPositionMs: Long = 0L
        private set

    var onStateChanged: ((Boolean) -> Unit)? = null
    var onPositionUpdate: ((positionMs: Long, durationMs: Long) -> Unit)? = null
    var onTrackEnded: (() -> Unit)? = null
    var onError: ((String) -> Unit)? = null
    var onNetworkError: ((videoId: String, positionSec: Float) -> Unit)? = null

    private val networkRestoredListener: () -> Unit = {
        mainHandler.post {
            if (!isUserPaused && isPlaying && currentVideoId != null) {
                val posSec = (currentPositionMs / 1000f).coerceAtLeast(0f)
                Log.i(TAG, "Network restored in OnlineYouTubePlayerManager! Resuming $currentVideoId from ${posSec}s")
                activePlayer?.play()
            }
        }
    }

    init {
        initialize()
        com.akshay.musicplayer.data.remote.NetworkMonitor.addOnNetworkRestoredListener(networkRestoredListener)
    }

    fun initialize() {
        if (Looper.myLooper() != Looper.getMainLooper()) {
            mainHandler.post { initialize() }
            return
        }

        if (playerView != null) return

        try {
            val view = YouTubePlayerView(context)
            view.enableAutomaticInitialization = false
            view.enableBackgroundPlayback(true)

            // Configure YouTube IFrame Player options according to Zuno's reference:
            val builder = IFramePlayerOptions.Builder(context)
                .controls(0)
                .autoplay(1)

            try {
                val field = builder.javaClass.getDeclaredField("builderOptions")
                field.isAccessible = true
                val json = field.get(builder) as org.json.JSONObject
                json.put("widget_referrer", "https://music.youtube.com/")
                json.put("playsinline", 1)
                json.put("disablekb", 1)
                json.put("rel", 0)
                json.put("iv_load_policy", 3)
                json.put("modestbranding", 1)
                json.put("showinfo", 0)
                json.put("fs", 0)
                json.put("autohide", 1)
            } catch (e: Exception) {
                Log.w(TAG, "Failed to inject widget_referrer", e)
            }

            val options = builder.build()

            // Find internal WebView and set appropriate settings
            findWebView(view)?.let { wv ->
                @android.annotation.SuppressLint("SetJavaScriptEnabled")
                wv.settings.apply {
                    domStorageEnabled = true
                    javaScriptEnabled = true
                    mediaPlaybackRequiresUserGesture = false
                    cacheMode = android.webkit.WebSettings.LOAD_DEFAULT
                }
                wv.webViewClient = object : android.webkit.WebViewClient() {
                    override fun shouldInterceptRequest(
                        view: android.webkit.WebView?,
                        request: android.webkit.WebResourceRequest?
                    ): android.webkit.WebResourceResponse? {
                        val reqUrl = request?.url?.toString() ?: ""
                        if (reqUrl.contains("googlevideo.com/videoplayback")) {
                            val vid = currentVideoId
                            if (vid != null) {
                                val isAudio = reqUrl.contains("mime=audio") ||
                                        reqUrl.contains("itag=140") ||
                                        reqUrl.contains("itag=251") ||
                                        reqUrl.contains("itag=139")
                                if (isAudio) {
                                    Log.d("NUCLEAR_STREAM_CAPTURE", "Active player audio stream active for $vid")
                                    com.akshay.musicplayer.data.remote.stream.OnlineStreamExtractor.cacheStreamUrl(vid, reqUrl)
                                }
                            }
                        }
                        return super.shouldInterceptRequest(view, request)
                    }

                    override fun onReceivedError(
                        view: android.webkit.WebView?,
                        request: android.webkit.WebResourceRequest?,
                        error: android.webkit.WebResourceError?
                    ) {
                        super.onReceivedError(view, request, error)
                        Log.d(TAG, "WebView onReceivedError: ${error?.description}")
                    }
                }
                wv.webChromeClient = object : android.webkit.WebChromeClient() {
                    override fun onConsoleMessage(cm: android.webkit.ConsoleMessage?): Boolean {
                        Log.d("NUCLEAR_WV_CONSOLE", "${cm?.message()} (${cm?.sourceId()}:${cm?.lineNumber()})")
                        return super.onConsoleMessage(cm)
                    }
                }
            }

            view.initialize(object : AbstractYouTubePlayerListener() {
                override fun onReady(youTubePlayer: YouTubePlayer) {
                    Log.d(TAG, "YouTubePlayer is ready!")
                    activePlayer = youTubePlayer
                    isReady = true

                    // Apply allow attributes on the embedded iframe and clean YT embed UI styles.
                    findWebView(view)?.evaluateJavascript(
                        """
                        (function() {
                            var ifr = document.querySelector('iframe');
                            if (ifr) {
                                ifr.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
                            }
                            var style = document.createElement('style');
                            style.innerHTML = `
                                html, body, iframe, #youTubePlayerDOM {
                                    width: 100% !important;
                                    height: 100% !important;
                                }
                                .ytp-chrome-top, .ytp-title, .ytp-watermark, .ytp-pause-overlay,
                                .ytp-ce-element, .ytp-ce-covering-overlay, .ytp-cards-teaser,
                                .ytp-show-cards-title, .ytp-share-button, .ytp-youtube-button,
                                .ytp-gradient-top, .ytp-gradient-bottom, .ytp-title-channel {
                                    display: none !important;
                                    opacity: 0 !important;
                                    visibility: hidden !important;
                                    pointer-events: none !important;
                                }
                            `;
                            document.head.appendChild(style);
                        })();
                        """.trimIndent(), null
                    )

                    val pending = pendingVideoId
                    if (pending != null) {
                        val isCue = pendingCueOnly
                        pendingVideoId = null
                        pendingCueOnly = false
                        if (isCue) {
                            cueVideoInternal(pending, pendingStartSeconds)
                        } else {
                            loadVideoInternal(pending, pendingStartSeconds)
                        }
                    }
                }

                override fun onStateChange(youTubePlayer: YouTubePlayer, state: PlayerConstants.PlayerState) {
                    Log.d(TAG, "YouTubePlayer onStateChange: $state (video: $currentVideoId, loading: $isLoadingNewVideo, isPlaying: $isPlaying, isUserPaused: $isUserPaused)")
                    when (state) {
                        PlayerConstants.PlayerState.PLAYING -> {
                            isLoadingNewVideo = false
                            isPlaying = true
                            isBuffering = false
                            val now = android.os.SystemClock.elapsedRealtime()
                            val playDuration = now - lastPlayingTimestamp
                            // Only reset auto-resume retries if playback was stable (>2s)
                            // Brief PLAYING→PAUSED flashes (<2s) during screen-off should NOT reset
                            if (lastPlayingTimestamp == 0L || playDuration > 2000L) {
                                autoResumeRetries = 0
                            }
                            lastPlayingTimestamp = now
                            onStateChanged?.invoke(true)
                        }
                        PlayerConstants.PlayerState.BUFFERING -> {
                            Log.d(TAG, "YouTubePlayer BUFFERING for $currentVideoId (pos: ${currentPositionMs}ms, loaded: $currentLoadedFraction)")
                            isBuffering = true
                        }
                        PlayerConstants.PlayerState.VIDEO_CUED -> {
                            if (isLoadingNewVideo || (isPlaying && !isUserPaused)) {
                                Log.d(TAG, "YouTubePlayer VIDEO_CUED -> auto-starting playback for $currentVideoId")
                                youTubePlayer.play()
                            }
                        }
                        PlayerConstants.PlayerState.PAUSED -> {
                            if (isLoadingNewVideo) {
                                Log.d(TAG, "Ignoring transient PAUSED state during video load for $currentVideoId")
                                youTubePlayer.play()
                                return
                            }
                            Log.d(TAG, "YouTubePlayer PAUSED for $currentVideoId (isUserPaused: $isUserPaused)")
                            if (!isUserPaused) {
                                autoResumeRetries++
                                if (autoResumeRetries <= MAX_AUTO_RESUME_RETRIES) {
                                    Log.d(TAG, "Auto-resuming: PAUSED was not user-initiated (screen off?), retry $autoResumeRetries/$MAX_AUTO_RESUME_RETRIES for $currentVideoId")
                                    mainHandler.postDelayed({
                                        if (!isUserPaused && currentVideoId != null) {
                                            activePlayer?.play()
                                        }
                                    }, 200L)
                                    return
                                } else {
                                    Log.w(TAG, "Auto-resume retries exhausted ($MAX_AUTO_RESUME_RETRIES) for $currentVideoId, accepting pause")
                                }
                            }
                            isPlaying = false
                            isBuffering = false
                            onStateChanged?.invoke(false)
                        }
                        PlayerConstants.PlayerState.ENDED -> {
                            if (isLoadingNewVideo) {
                                Log.d(TAG, "Ignoring stale ENDED state during video load for $currentVideoId")
                                return
                            }
                            // Guard against premature or spurious ENDED events during loading/buffering
                            val isGenuineEnd = durationMs > 10_000L && currentPositionMs >= (durationMs - 4000L)
                            if (!isGenuineEnd) {
                                Log.w(TAG, "Ignoring premature ENDED event for $currentVideoId at pos=${currentPositionMs}ms / dur=${durationMs}ms")
                                if (isPlaying && !isUserPaused) {
                                    youTubePlayer.play()
                                }
                                return
                            }
                            Log.d(TAG, "YouTubePlayer onStateChange: genuine ENDED (video: $currentVideoId) -> advancing to next track")
                            isLoadingNewVideo = false
                            isPlaying = false
                            isBuffering = false
                            onTrackEnded?.invoke()
                        }
                        else -> {}
                    }
                }

                override fun onVideoLoadedFraction(youTubePlayer: YouTubePlayer, loadedFraction: Float) {
                    currentLoadedFraction = loadedFraction
                    val bufferedMs = (loadedFraction * durationMs).toLong()
                    val bufferAheadMs = (bufferedMs - currentPositionMs).coerceAtLeast(0L)
                    // If buffer ahead is thin (< 15 seconds), aggressively ensure quality is set to 'tiny' to build buffer layer
                    if (bufferAheadMs < 15_000L && durationMs > 20_000L) {
                        findWebView(view)?.evaluateJavascript(
                            "if (typeof player !== 'undefined' && player && player.setPlaybackQuality) { player.setPlaybackQuality('tiny'); }",
                            null
                        )
                    }
                }

                override fun onCurrentSecond(youTubePlayer: YouTubePlayer, second: Float) {
                    currentPositionMs = (second * 1000).toLong()
                    onPositionUpdate?.invoke(currentPositionMs, durationMs)
                }

                override fun onVideoDuration(youTubePlayer: YouTubePlayer, duration: Float) {
                    durationMs = (duration * 1000).toLong()
                    Log.d(TAG, "YouTubePlayer onVideoDuration: ${duration}s ($durationMs ms)")
                    onPositionUpdate?.invoke(currentPositionMs, durationMs)
                }

                override fun onError(youTubePlayer: YouTubePlayer, error: PlayerConstants.PlayerError) {
                    if (currentVideoId == null) {
                        // Ignore harmless initial ready check error before any video has been loaded
                        return
                    }
                    val isNetworkDown = !com.akshay.musicplayer.data.remote.NetworkMonitor.isConnected()
                    val isLikelyNetworkIssue = isNetworkDown ||
                            error == PlayerConstants.PlayerError.HTML_5_PLAYER ||
                            error.name.contains("NETWORK", ignoreCase = true)

                    Log.e(TAG, "YouTubePlayer onError: $error (isNetworkDown=$isNetworkDown, pos=${currentPositionMs}ms) for video $currentVideoId")
                    if (isLikelyNetworkIssue) {
                        isPlaying = false
                        isBuffering = false
                        onNetworkError?.invoke(currentVideoId ?: "", (currentPositionMs / 1000f).coerceAtLeast(0f))
                        return
                    }
                    onError?.invoke(error.name)
                }
            }, options)

            playerView = view
            Log.d(TAG, "YouTubePlayerView successfully created and initialized with background playback")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to initialize YouTubePlayerView", e)
        }
    }

    private fun findWebView(view: View): WebView? {
        if (view is WebView) return view
        if (view is ViewGroup) {
            for (i in 0 until view.childCount) {
                val found = findWebView(view.getChildAt(i))
                if (found != null) return found
            }
        }
        return null
    }

    fun cueVideo(videoId: String, startSeconds: Float = 0f) {
        currentVideoId = videoId
        durationMs = 0L
        currentPositionMs = (startSeconds * 1000).toLong()
        autoResumeRetries = 0
        isLoadingNewVideo = false
        isPlaying = false

        mainHandler.post {
            if (!isReady || activePlayer == null) {
                Log.d(TAG, "Player not ready yet, queuing cue videoId: $videoId at ${startSeconds}s")
                pendingVideoId = videoId
                pendingStartSeconds = startSeconds
                pendingCueOnly = true
                if (playerView == null) {
                    initialize()
                }
                return@post
            }
            cueVideoInternal(videoId, startSeconds)
        }
    }

    private fun cueVideoInternal(videoId: String, startSeconds: Float) {
        try {
            Log.d(TAG, "Cueing video: $videoId at ${startSeconds}s")
            activePlayer?.cueVideo(videoId, startSeconds)
        } catch (e: Exception) {
            Log.e(TAG, "Error cueing video: $videoId", e)
        }
    }

    fun playVideo(videoId: String, startSeconds: Float = 0f) {
        currentVideoId = videoId
        durationMs = 0L
        currentPositionMs = (startSeconds * 1000).toLong()
        autoResumeRetries = 0
        pendingCueOnly = false
        isLoadingNewVideo = true
        isPlaying = true
        isUserPaused = false
        isBuffering = false

        mainHandler.post {
            if (!isReady || activePlayer == null) {
                Log.d(TAG, "Player not ready yet, queuing videoId: $videoId at ${startSeconds}s")
                pendingVideoId = videoId
                pendingStartSeconds = startSeconds
                pendingCueOnly = false
                if (playerView == null) {
                    initialize()
                }
                return@post
            }
            loadVideoInternal(videoId, startSeconds)
        }
    }

    fun reloadAndPlay(videoId: String, startSeconds: Float = 0f) {
        val sameVideo = (currentVideoId == videoId)
        currentVideoId = videoId
        if (!sameVideo) {
            durationMs = 0L
        }
        currentPositionMs = (startSeconds * 1000).toLong()
        pendingCueOnly = false
        isLoadingNewVideo = true
        isPlaying = true
        isUserPaused = false
        isBuffering = false

        mainHandler.post {
            if (playerView == null || !isReady || activePlayer == null) {
                Log.d(TAG, "reloadAndPlay: player not ready, initializing fresh for $videoId at ${startSeconds}s")
                initialize()
                playVideo(videoId, startSeconds)
                return@post
            }

            playerView?.let { pv ->
                findWebView(pv)?.let { wv ->
                    Log.d(TAG, "reloadAndPlay: issuing JS loadVideoById for $videoId at ${startSeconds}s")
                    wv.evaluateJavascript(
                        """
                        (function() {
                            try {
                                if (typeof player !== 'undefined' && player && player.loadVideoById) {
                                    player.loadVideoById('$videoId', $startSeconds);
                                    if (player.setPlaybackQuality) player.setPlaybackQuality('tiny');
                                    var v = document.querySelector('video');
                                    if (v) {
                                        v.preload = 'auto';
                                        v.setAttribute('preload', 'auto');
                                    }
                                    player.playVideo();
                                    return true;
                                }
                            } catch(e) {}
                            return false;
                        })();
                        """.trimIndent()
                    ) { result ->
                        if (result != "true") {
                            Log.d(TAG, "JS loadVideoById returned $result, falling back to activePlayer.loadVideo")
                            loadVideoInternal(videoId, startSeconds)
                        }
                    }
                } ?: loadVideoInternal(videoId, startSeconds)
            } ?: loadVideoInternal(videoId, startSeconds)
        }
    }

    private fun loadVideoInternal(videoId: String, startSeconds: Float) {
        try {
            Log.d(TAG, "Loading and playing video: $videoId at ${startSeconds}s")
            activePlayer?.loadVideo(videoId, startSeconds)
            activePlayer?.play()
            playerView?.let { pv ->
                findWebView(pv)?.evaluateJavascript(
                    """
                    (function() {
                        if (typeof player !== 'undefined' && player) {
                            var v = document.querySelector('video');
                            if (v) {
                                v.preload = 'auto';
                                v.setAttribute('preload', 'auto');
                            }
                            if (player.playVideo) player.playVideo();
                        }
                    })();
                    """.trimIndent(), null
                )
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error loading video: $videoId", e)
        }
    }

    fun play() {
        isLoadingNewVideo = false
        isUserPaused = false
        mainHandler.post {
            activePlayer?.play()
            isPlaying = true
            onStateChanged?.invoke(true)
        }
    }

    fun pause() {
        isLoadingNewVideo = false
        isUserPaused = true
        mainHandler.post {
            activePlayer?.pause()
            isPlaying = false
            onStateChanged?.invoke(false)
        }
    }

    fun togglePlayPause() {
        if (isPlaying) {
            pause()
        } else {
            play()
        }
    }

    fun seekTo(seconds: Float) {
        currentPositionMs = (seconds * 1000).toLong()
        mainHandler.post {
            activePlayer?.seekTo(seconds)
        }
    }

    fun release() {
        com.akshay.musicplayer.data.remote.NetworkMonitor.removeOnNetworkRestoredListener(networkRestoredListener)
        mainHandler.post {
            try {
                playerView?.release()
            } catch (e: Exception) {
                Log.e(TAG, "Error releasing playerView", e)
            }
            playerView = null
            activePlayer = null
            isReady = false
            currentVideoId = null
            isPlaying = false
            isUserPaused = false
            isBuffering = false
        }
    }
}
