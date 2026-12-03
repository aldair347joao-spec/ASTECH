package com.aldairone.mobile

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.projection.MediaProjectionManager
import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import io.livekit.android.LiveKit
import io.livekit.android.renderer.SurfaceViewRenderer
import io.livekit.android.room.Room
import io.livekit.android.events.RoomEvent
import io.livekit.android.events.collect
import io.livekit.android.room.track.Track
import io.livekit.android.room.track.LocalVideoTrack
import io.livekit.android.room.track.VideoTrack
import io.livekit.android.room.track.screencapture.ScreenCaptureParams
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import okhttp3.*
import org.json.JSONObject
import java.io.IOException

class LiveClassActivity : AppCompatActivity() {

    private val apiBase =
        "https://astech-l7vb.onrender.com/api"

    private val client = OkHttpClient()

    private lateinit var room: Room

    private lateinit var statusText: TextView
    private lateinit var remoteRenderer: SurfaceViewRenderer
    private lateinit var localRenderer: SurfaceViewRenderer

    private lateinit var remotePlaceholder: TextView
    private lateinit var localPlaceholder: TextView

    private lateinit var microphoneButton: Button
    private lateinit var cameraButton: Button
    private lateinit var screenShareButton: Button
    private lateinit var leaveButton: Button

    private lateinit var participantsText: TextView

    private var connected = false
    private var microphoneEnabled = true
    private var cameraEnabled = true
    private var screenShareEnabled = false

    private var localVideoTrack: LocalVideoTrack? = null
    private var remoteVideoTrack: VideoTrack? = null
    private var remoteScreenShareTrack: VideoTrack? = null

    private var roomEventsJob: Job? = null

    private val screenCaptureLauncher =
        registerForActivityResult(
            ActivityResultContracts.StartActivityForResult()
        ) { result ->

            val data = result.data

            if (
                result.resultCode != Activity.RESULT_OK ||
                data == null
            ) {
                statusText.text =
                    "A partilha de ecrã foi cancelada."
                return@registerForActivityResult
            }

            if (!connected) {
                statusText.text =
                    "Não estás ligado à aula."
                return@registerForActivityResult
            }

            startScreenShare(data)
        }

    private val permissionsLauncher =
        registerForActivityResult(
            ActivityResultContracts.RequestMultiplePermissions()
        ) { permissions ->

            val audioGranted =
                permissions[Manifest.permission.RECORD_AUDIO] == true

            val cameraGranted =
                permissions[Manifest.permission.CAMERA] == true

            if (audioGranted && cameraGranted) {
                requestRoomToken()
            } else {
                statusText.text =
                    "Autoriza a câmara e o microfone para entrar na aula."
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        setContentView(R.layout.activity_live_class)

        initializeViews()
        initializeRoom()

        val sessionId = intent.getStringExtra("sessionId")

        if (sessionId.isNullOrBlank()) {
            statusText.text = "Identificador da aula inválido."
            return
        }

        setupButtons()
        checkPermissionsAndConnect()
    }

    private fun initializeViews() {

        statusText =
            findViewById(R.id.liveClassStatus)

        remoteRenderer =
            findViewById(R.id.remoteVideoRenderer)

        localRenderer =
            findViewById(R.id.localVideoRenderer)

        remotePlaceholder =
            findViewById(R.id.remoteVideoPlaceholder)

        localPlaceholder =
            findViewById(R.id.localVideoPlaceholder)

        microphoneButton =
            findViewById(R.id.btnMicrophone)

        cameraButton =
            findViewById(R.id.btnCamera)

        screenShareButton =
            findViewById(R.id.btnScreenShare)

        leaveButton =
            findViewById(R.id.btnLeaveClass)

        participantsText =
            findViewById(R.id.liveParticipantsList)
    }

    private fun initializeRoom() {

        room = LiveKit.create(applicationContext)

        room.initVideoRenderer(remoteRenderer)
        room.initVideoRenderer(localRenderer)
    }

    private fun setupButtons() {

        microphoneButton.setOnClickListener {

            if (!connected) {
                return@setOnClickListener
            }

            lifecycleScope.launch {

                try {

                    val newState = !microphoneEnabled

                    room.localParticipant
                        .setMicrophoneEnabled(newState)

                    microphoneEnabled = newState

                    microphoneButton.text =
                        if (microphoneEnabled) {
                            "Desligar microfone"
                        } else {
                            "Ligar microfone"
                        }

                } catch (error: Exception) {

                    statusText.text =
                        "Não foi possível alterar o microfone."
                }
            }
        }

        cameraButton.setOnClickListener {

            if (!connected) {
                return@setOnClickListener
            }

            lifecycleScope.launch {

                try {

                    val newState = !cameraEnabled

                    room.localParticipant
                        .setCameraEnabled(newState)

                    cameraEnabled = newState

                    cameraButton.text =
                        if (cameraEnabled) {
                            "Desligar câmara"
                        } else {
                            "Ligar câmara"
                        }

                    if (cameraEnabled) {

                        val publication =
                            room.localParticipant.getTrackPublication(
                                Track.Source.CAMERA
                            )

                        localVideoTrack =
                            publication?.track as? LocalVideoTrack

                        localVideoTrack?.addRenderer(localRenderer)

                        if (localVideoTrack != null) {
                            localRenderer.visibility = View.VISIBLE
                            localPlaceholder.visibility = View.GONE
                        }

                    } else {

                        localVideoTrack?.removeRenderer(localRenderer)

                        localRenderer.visibility = View.INVISIBLE
                        localPlaceholder.visibility = View.VISIBLE
                    }

                } catch (error: Exception) {

                    statusText.text =
                        "Não foi possível alterar a câmara."
                }
            }
        }

        screenShareButton.setOnClickListener {

            if (!connected) {
                return@setOnClickListener
            }

            if (screenShareEnabled) {

                stopScreenShare()

            } else {

                val projectionManager =
                    getSystemService(
                        MEDIA_PROJECTION_SERVICE
                    ) as MediaProjectionManager

                screenCaptureLauncher.launch(
                    projectionManager.createScreenCaptureIntent()
                )
            }
        }

        leaveButton.setOnClickListener {
            disconnectAndFinish()
        }

        microphoneButton.text = "Desligar microfone"
        cameraButton.text = "Desligar câmara"
        screenShareButton.text = "Partilhar ecrã"
    }

    private fun checkPermissionsAndConnect() {

        val audioGranted =
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.RECORD_AUDIO
            ) == PackageManager.PERMISSION_GRANTED

        val cameraGranted =
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.CAMERA
            ) == PackageManager.PERMISSION_GRANTED

        if (audioGranted && cameraGranted) {

            requestRoomToken()

        } else {

            permissionsLauncher.launch(
                arrayOf(
                    Manifest.permission.RECORD_AUDIO,
                    Manifest.permission.CAMERA
                )
            )
        }
    }

    private fun requestRoomToken() {

        statusText.text = "A validar o teu acesso à aula..."

        val sessionId =
            intent.getStringExtra("sessionId") ?: return

        val token = getSharedPreferences(
            "aldair_one",
            Context.MODE_PRIVATE
        ).getString("token", null)

        if (token.isNullOrBlank()) {

            statusText.text =
                "Sessão expirada. Volta a iniciar sessão."

            return
        }

        val request = Request.Builder()
            .url("$apiBase/livekit/sessions/$sessionId/token")
            .header("Authorization", "Bearer $token")
            .post(
                RequestBody.create(
                    null,
                    ByteArray(0)
                )
            )
            .build()

        client.newCall(request).enqueue(object : Callback {

            override fun onFailure(
                call: Call,
                e: IOException
            ) {

                runOnUiThread {

                    statusText.text =
                        "Não foi possível contactar o servidor."
                }
            }

            override fun onResponse(
                call: Call,
                response: Response
            ) {

                val responseText =
                    response.body?.string().orEmpty()

                try {

                    val json = JSONObject(responseText)

                    if (
                        !response.isSuccessful ||
                        !json.optBoolean("success")
                    ) {

                        runOnUiThread {

                            statusText.text =
                                json.optString(
                                    "message",
                                    "Acesso à sala recusado."
                                )
                        }

                        return
                    }

                    val connection =
                        json.getJSONObject("connection")

                    val serverUrl =
                        connection.getString("serverUrl")

                    val participantToken =
                        connection.getString("token")

                    runOnUiThread {

                        connectToLiveKit(
                            serverUrl,
                            participantToken
                        )
                    }

                } catch (error: Exception) {

                    runOnUiThread {

                        statusText.text =
                            "Não foi possível validar o acesso."
                    }
                }
            }
        })
    }

    private fun connectToLiveKit(
        serverUrl: String,
        participantToken: String
    ) {

        statusText.text = "A ligar à sala..."

        roomEventsJob?.cancel()

        roomEventsJob = lifecycleScope.launch {

            room.events.collect { event ->

                when (event) {

                    is RoomEvent.ParticipantConnected,
                    is RoomEvent.ParticipantDisconnected,
                    is RoomEvent.ParticipantNameChanged -> {

                        runOnUiThread {
                            renderParticipants()
                        }
                    }

                    is RoomEvent.TrackSubscribed -> {

                        when (event.publication.source) {

                            Track.Source.SCREEN_SHARE -> {

                                attachRemoteScreenShare(
                                    event.track as? VideoTrack
                                )
                            }

                            Track.Source.CAMERA -> {

                                attachRemoteVideo(
                                    event.track as? VideoTrack
                                )
                            }

                            else -> Unit
                        }
                    }

                    is RoomEvent.TrackUnsubscribed -> {

                        runOnUiThread {

                            handleRemoteTrackUnsubscribed(
                                event.track,
                                event.publications.source
                            )
                        }
                    }

                    else -> Unit
                }
            }
        }

        lifecycleScope.launch {

            try {

                room.connect(
                    serverUrl,
                    participantToken
                )

                room.localParticipant
                    .setMicrophoneEnabled(true)

                room.localParticipant
                    .setCameraEnabled(true)

                microphoneEnabled = true
                cameraEnabled = true

                val publication =
                    room.localParticipant.getTrackPublication(
                        Track.Source.CAMERA
                    )

                localVideoTrack =
                    publication?.track as? LocalVideoTrack

                localVideoTrack?.addRenderer(localRenderer)

                if (localVideoTrack != null) {

                    localRenderer.visibility = View.VISIBLE
                    localPlaceholder.visibility = View.GONE
                }

                connected = true

                renderParticipants()

                statusText.text =
                    "Ligado à sala de aula."

            } catch (error: Exception) {

                connected = false
                roomEventsJob?.cancel()

                statusText.text =
                    "Erro ao entrar na sala: ${error.message}"
            }
        }
    }

    private fun renderParticipants() {

        if (!::participantsText.isInitialized) return
        if (!::room.isInitialized) return

        val names = mutableListOf<String>()

        val localName =
            room.localParticipant.name
                ?.takeIf { it.isNotBlank() }
                ?: "Tu"

        names.add("• $localName (Tu)")

        room.remoteParticipants.values.forEach { participant ->

            val name =
                participant.name
                    ?.takeIf { it.isNotBlank() }
                    ?: participant.identity?.value
                    ?: "Participante"

            names.add("• $name")
        }

        participantsText.text =
            "Participantes (${names.size})\n" +
            names.joinToString("\n")
    }

    private fun attachRemoteVideo(track: VideoTrack?) {

        if (track == null) return

        runOnUiThread {

            try {

                remoteVideoTrack?.let {
                    if (remoteScreenShareTrack == null) {
                        it.removeRenderer(remoteRenderer)
                    }
                }

                remoteVideoTrack = track

                if (remoteScreenShareTrack == null) {

                    track.addRenderer(remoteRenderer)

                    remoteRenderer.visibility = View.VISIBLE
                    remotePlaceholder.visibility = View.GONE

                    statusText.text =
                        "Vídeo de um participante recebido."
                }

            } catch (error: Exception) {

                statusText.text =
                    "Não foi possível apresentar o vídeo remoto."
            }
        }
    }

    private fun attachRemoteScreenShare(track: VideoTrack?) {

        if (track == null) return

        runOnUiThread {

            try {

                remoteVideoTrack?.removeRenderer(remoteRenderer)

                remoteScreenShareTrack?.removeRenderer(
                    remoteRenderer
                )

                remoteScreenShareTrack = track

                track.addRenderer(remoteRenderer)

                remoteRenderer.visibility = View.VISIBLE
                remotePlaceholder.visibility = View.GONE

                statusText.text =
                    "Um participante está a partilhar o ecrã."

            } catch (error: Exception) {

                statusText.text =
                    "Não foi possível apresentar o ecrã partilhado."
            }
        }
    }

    private fun handleRemoteTrackUnsubscribed(
        track: Track,
        source: Track.Source
    ) {

        when (source) {

            Track.Source.SCREEN_SHARE -> {

                if (remoteScreenShareTrack === track) {

                    remoteScreenShareTrack?.removeRenderer(
                        remoteRenderer
                    )

                    remoteScreenShareTrack = null

                    if (remoteVideoTrack != null) {

                        remoteVideoTrack?.addRenderer(
                            remoteRenderer
                        )

                        remoteRenderer.visibility = View.VISIBLE
                        remotePlaceholder.visibility = View.GONE

                    } else {

                        remoteRenderer.visibility = View.INVISIBLE
                        remotePlaceholder.visibility = View.VISIBLE
                    }

                    statusText.text =
                        "A partilha de ecrã terminou."
                }
            }

            Track.Source.CAMERA -> {

                if (remoteVideoTrack === track) {

                    if (remoteScreenShareTrack == null) {

                        remoteVideoTrack?.removeRenderer(
                            remoteRenderer
                        )
                    }

                    remoteVideoTrack = null

                    if (remoteScreenShareTrack == null) {

                        remoteRenderer.visibility = View.INVISIBLE
                        remotePlaceholder.visibility = View.VISIBLE
                    }
                }
            }

            else -> Unit
        }
    }

    private fun startScreenShare(data: Intent) {

        statusText.text =
            "A iniciar a partilha de ecrã..."

        lifecycleScope.launch {

            try {

                val enabled =
                    room.localParticipant.setScreenShareEnabled(
                        true,
                        ScreenCaptureParams(
                            data,
                            onStop = {

                                runOnUiThread {

                                    screenShareEnabled = false

                                    screenShareButton.text =
                                        "Partilhar ecrã"

                                    statusText.text =
                                        "A partilha de ecrã terminou."
                                }
                            }
                        )
                    )

                if (enabled) {

                    screenShareEnabled = true

                    screenShareButton.text =
                        "Parar partilha"

                    statusText.text =
                        "Estás a partilhar o teu ecrã."

                } else {

                    screenShareEnabled = false

                    statusText.text =
                        "Não foi possível iniciar a partilha."
                }

            } catch (error: Exception) {

                screenShareEnabled = false

                screenShareButton.text =
                    "Partilhar ecrã"

                statusText.text =
                    "Erro na partilha: ${error.message}"
            }
        }
    }

    private fun stopScreenShare() {

        lifecycleScope.launch {

            try {

                room.localParticipant
                    .setScreenShareEnabled(false)

                screenShareEnabled = false

                screenShareButton.text =
                    "Partilhar ecrã"

                statusText.text =
                    "Deixaste de partilhar o teu ecrã."

            } catch (error: Exception) {

                statusText.text =
                    "Não foi possível parar a partilha."
            }
        }
    }

    private fun disconnectAndFinish() {

        if (!::room.isInitialized) {
            finish()
            return
        }

        connected = false

        roomEventsJob?.cancel()

        lifecycleScope.launch {

            try {

                if (screenShareEnabled) {

                    room.localParticipant
                        .setScreenShareEnabled(false)

                    screenShareEnabled = false
                }

                remoteScreenShareTrack?.removeRenderer(
                    remoteRenderer
                )

                remoteVideoTrack?.removeRenderer(
                    remoteRenderer
                )

                localVideoTrack?.removeRenderer(
                    localRenderer
                )

                room.disconnect()
                room.release()

            } catch (error: Exception) {

                // A atividade será encerrada mesmo
                // se a desconexão encontrar algum problema.
            }

            finish()
        }
    }

    override fun onDestroy() {
        super.onDestroy()

        connected = false

        roomEventsJob?.cancel()

        if (::room.isInitialized && !isFinishing) {

            lifecycleScope.launch {

                try {

                    if (screenShareEnabled) {
                        room.localParticipant
                            .setScreenShareEnabled(false)
                    }

                    remoteScreenShareTrack?.removeRenderer(
                        remoteRenderer
                    )

                    remoteVideoTrack?.removeRenderer(
                        remoteRenderer
                    )

                    localVideoTrack?.removeRenderer(
                        localRenderer
                    )

                    room.disconnect()
                    room.release()

                } catch (error: Exception) {

                    // Limpeza final.
                }
            }
        }
    }
}
