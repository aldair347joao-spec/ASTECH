package com.aldairone.mobile

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.view.Gravity
import android.widget.*
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.text.NumberFormat
import java.util.Locale

class MainActivity : AppCompatActivity() {

    private val apiBase = "https://astech-l7vb.onrender.com/api"
    private val client = OkHttpClient()

    private lateinit var root: LinearLayout
    private lateinit var statusText: TextView

    private var accessToken: String? = null
    private var pendingEmail: String? = null

    private var selectedClass: JSONObject? = null
    private var selectedCourse: JSONObject? = null
    private var paymentSettings = JSONObject()
    private var selectedPaymentMethod = "multicaixa_express"

    private var proofName: String? = null
    private var proofMime: String? = null
    private var proofBase64: String? = null

    private val backgroundColor = Color.rgb(10, 16, 32)
    private val cardColor = Color.rgb(22, 32, 54)
    private val accentColor = Color.rgb(48, 126, 255)
    private val textColor = Color.WHITE
    private val mutedColor = Color.rgb(170, 183, 205)

    private val filePicker = 2001

    private fun preferences() =
        getSharedPreferences("aldair_one", Context.MODE_PRIVATE)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        accessToken = preferences().getString("token", null)

        if (!accessToken.isNullOrBlank()) {
            loadAcademy()
        } else {
            showLogin()
        }
    }

    // =====================================================
    // INTERFACE
    // =====================================================

    private fun createRoot() {
    root = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setBackgroundColor(backgroundColor)

        ResponsiveUi.applyContentSpacing(
            this@MainActivity,
            this
        )
    }

    setContentView(
        ResponsiveUi.createScrollContainer(
            this,
            root
        )
    )
}

    private fun addText(
        parent: LinearLayout,
        value: String,
        size: Float,
        color: Int,
        bold: Boolean = false
    ): TextView {
        val text = TextView(this).apply {
            this.text = value
            textSize = size
            setTextColor(color)

            if (bold) setTypeface(null, Typeface.BOLD)

            setPadding(0, 8, 0, 8)
        }

        parent.addView(text)
        return text
    }

    
            private fun addInput(
    parent: LinearLayout,
    hintText: String,
    password: Boolean = false,
    numeric: Boolean = false
): EditText {

    val input = EditText(this).apply {
        hint = hintText
        setHintTextColor(mutedColor)
        setTextColor(textColor)
        textSize = 15f
        setSingleLine(true)

        setPadding(
            ResponsiveUi.dp(this@MainActivity, 18),
            ResponsiveUi.dp(this@MainActivity, 14),
            ResponsiveUi.dp(this@MainActivity, 18),
            ResponsiveUi.dp(this@MainActivity, 14)
        )

        background = roundedBackground(cardColor, 16)

        inputType = when {
            password ->
                android.text.InputType.TYPE_CLASS_TEXT or
                android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD

            numeric ->
                android.text.InputType.TYPE_CLASS_NUMBER

            else ->
                android.text.InputType.TYPE_CLASS_TEXT or
                android.text.InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
        }
    }

    val params = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
    )

    params.setMargins(
        0,
        ResponsiveUi.dp(this@MainActivity, 8),
        0,
        ResponsiveUi.dp(this@MainActivity, 14)
    )

    parent.addView(input, params)

    return input
}

private fun addButton(
    parent: LinearLayout,
    label: String,
    onClick: () -> Unit
): Button {

    val button = Button(this).apply {
        text = label
        textSize = 14f
        setTextColor(Color.WHITE)
        isAllCaps = false
        background = roundedBackground(accentColor, 16)

        ResponsiveUi.applyButtonSize(
            this@MainActivity,
            this
        )

        setOnClickListener {
            onClick()
        }
    }

    val params = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
    )

    params.setMargins(
        0,
        ResponsiveUi.dp(this@MainActivity, 6),
        0,
        ResponsiveUi.dp(this@MainActivity, 6)
    )

    parent.addView(button, params)

    return button
}

    private fun roundedBackground(
        color: Int,
        radius: Int
    ): GradientDrawable {
        return GradientDrawable().apply {
            setColor(color)
            cornerRadius = radius.toFloat()
        }
    }

    private fun showHeader() {
        addText(root, "ALDAIR ONE", 30f, textColor, true)
        addText(
            root,
            "ONE PLATFORM. MULTIPLE SOLUTIONS.",
            11f,
            accentColor,
            true
        )
    }

    private fun showStatus(message: String) {
        runOnUiThread {
            if (::statusText.isInitialized) {
                statusText.text = message
            }
        }
    }

    private fun formatPrice(amount: Double, currency: String): String {
        val formatter = NumberFormat.getNumberInstance(Locale("pt", "AO"))
        formatter.maximumFractionDigits = 2
        return "${formatter.format(amount)} $currency"
    }

    private fun apiRequest(
        path: String,
        method: String = "GET",
        body: JSONObject? = null,
        callback: (Boolean, JSONObject, Int) -> Unit
    ) {
        val token = accessToken

        if (token.isNullOrBlank()) {
            runOnUiThread { showLogin() }
            return
        }

        val builder = Request.Builder()
            .url("$apiBase$path")
            .header("Authorization", "Bearer $token")

        when (method) {
            "POST" -> builder.post(
                (body ?: JSONObject()).toString()
                    .toRequestBody("application/json; charset=utf-8".toMediaType())
            )

            "PATCH" -> builder.patch(
                (body ?: JSONObject()).toString()
                    .toRequestBody("application/json; charset=utf-8".toMediaType())
            )

            else -> builder.get()
        }

        client.newCall(builder.build()).enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                callback(false, JSONObject(), 0)
            }

            override fun onResponse(call: Call, response: Response) {
                val code = response.code
                val responseText = response.body?.string().orEmpty()

                val json = try {
                    JSONObject(responseText)
                } catch (_: Exception) {
                    JSONObject()
                }

                response.close()

                if (code == 401) {
                    clearLocalSession()
                    runOnUiThread { showLogin() }
                    return
                }

                callback(code in 200..299, json, code)
            }
        })
    }

    // =====================================================
    // AUTENTICAÇÃO OTP
    // =====================================================

    private fun showLogin() {
        createRoot()
        root.gravity = Gravity.CENTER_VERTICAL

        showHeader()

        addText(root, "Bem-vindo à Academy", 24f, textColor, true)
        addText(
            root,
            "Entra na tua conta para aceder à plataforma.",
            14f,
            mutedColor
        )

        val emailInput = addInput(root, "Endereço de email")
        val passwordInput = addInput(root, "Palavra-passe", password = true)

        statusText = addText(root, "", 13f, mutedColor)

        addButton(root, "Entrar na plataforma") {
            val email = emailInput.text.toString().trim().lowercase()
            val password = passwordInput.text.toString()

            if (email.isBlank() || password.isBlank()) {
                statusText.text = "Preenche o email e a palavra-passe."
                return@addButton
            }

            if (!android.util.Patterns.EMAIL_ADDRESS.matcher(email).matches()) {
                statusText.text = "Introduz um email válido."
                return@addButton
            }

            login(email, password)
        }
    }

    private fun login(email: String, password: String) {
        statusText.text = "A validar as credenciais..."

        val body = JSONObject().apply {
            put("email", email)
            put("password", password)
        }

        apiWithoutToken("/auth/login", body) { success, json, code ->
            val requiresOtp = json.optBoolean("requiresOtp")

            runOnUiThread {
                if (requiresOtp) {
                    pendingEmail = json.optString("email", email)
                    showOtpVerification(pendingEmail!!)

                    if (!success) {
                        statusText.text = json.optString(
                            "message",
                            "Verifica o código enviado para o teu email."
                        )
                    }
                } else {
                    statusText.text = json.optString(
                        "message",
                        "Não foi possível iniciar sessão."
                    )
                }
            }
        }
    }

    private fun apiWithoutToken(
        path: String,
        body: JSONObject,
        callback: (Boolean, JSONObject, Int) -> Unit
    ) {
        val request = Request.Builder()
            .url("$apiBase$path")
            .post(
                body.toString().toRequestBody(
                    "application/json; charset=utf-8".toMediaType()
                )
            )
            .build()

        client.newCall(request).enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                callback(false, JSONObject(), 0)
            }

            override fun onResponse(call: Call, response: Response) {
                val code = response.code
                val text = response.body?.string().orEmpty()
                val json = try {
                    JSONObject(text)
                } catch (_: Exception) {
                    JSONObject()
                }
                response.close()
                callback(code in 200..299, json, code)
            }
        })
    }

    private fun showOtpVerification(email: String) {
        createRoot()
        root.gravity = Gravity.CENTER_VERTICAL
        showHeader()

        addText(root, "Verificação de segurança", 23f, textColor, true)
        addText(root, "Enviámos um código para $email", 14f, mutedColor)

        val codeInput = addInput(
            root,
            "Código OTP de 6 dígitos",
            numeric = true
        )

        statusText = addText(root, "", 13f, mutedColor)

        addButton(root, "Confirmar código") {
            val code = codeInput.text.toString().trim()

            if (code.length != 6 || !code.all { it.isDigit() }) {
                statusText.text = "Introduz o código de 6 dígitos."
                return@addButton
            }

            val body = JSONObject().apply {
                put("email", email)
                put("code", code)
            }

            statusText.text = "A confirmar o código..."

            apiWithoutToken("/auth/login/verify", body) { success, json, _ ->
                val token = json.optString("token")

                runOnUiThread {
                    if (!success || token.isBlank()) {
                        statusText.text = json.optString(
                            "message",
                            "Código inválido."
                        )
                        return@runOnUiThread
                    }

                    preferences().edit().putString("token", token).apply()
                    accessToken = token
                    pendingEmail = null
                    loadAcademy()
                }
            }
        }

        addButton(root, "Reenviar código") {
            val body = JSONObject().apply { put("email", email) }

            statusText.text = "A solicitar novo código..."

            apiWithoutToken("/auth/login/resend-code", body) { _, json, _ ->
                runOnUiThread {
                    statusText.text = json.optString(
                        "message",
                        "Pedido de reenvio processado."
                    )
                }
            }
        }

        addButton(root, "Voltar ao login") {
            pendingEmail = null
            showLogin()
        }
    }

    // =====================================================
    // ACADEMY - ECRÃ PRINCIPAL
    // =====================================================

    private fun loadAcademy() {
        createRoot()
        showHeader()

        addText(root, "A tua Academy", 23f, textColor, true)
        statusText = addText(root, "A carregar a plataforma...", 13f, mutedColor)

        apiRequest("/academy/courses", callback = { coursesOk, coursesJson, _ ->
            if (!coursesOk) {
                showStatus(coursesJson.optString("message", "Não foi possível carregar os cursos."))
                return@apiRequest
            }

            apiRequest("/academy/classes", callback = { classesOk, classesJson, _ ->
                if (!classesOk) {
                    showStatus(classesJson.optString("message", "Não foi possível carregar as turmas."))
                    return@apiRequest
                }

                apiRequest("/academy/enrollments", callback = { enrollmentsOk, enrollmentsJson, _ ->
                    runOnUiThread {
                        if (!enrollmentsOk) {
                            statusText.text = enrollmentsJson.optString(
                                "message",
                                "Não foi possível carregar as inscrições."
                            )
                            return@runOnUiThread
                        }

                        displayAcademy(
                            coursesJson.optJSONArray("courses") ?: JSONArray(),
                            classesJson.optJSONArray("classes") ?: JSONArray(),
                            enrollmentsJson.optJSONArray("enrollments") ?: JSONArray()
                        )
                    }
                })
            })
        })
    }

   
private fun displayAcademy(
    courses: JSONArray,
    classes: JSONArray,
    enrollments: JSONArray
) {
    createRoot()
    showHeader()

    addText(root, "Olá, estudante! 👋", 25f, textColor, true)

    addText(
        root,
        "O teu espaço de aprendizagem. Continua a desenvolver competências e acompanha a tua evolução.",
        14f,
        mutedColor
    )

    var activeCount = 0
    var pendingCount = 0

    for (i in 0 until enrollments.length()) {
        val enrollment = enrollments.optJSONObject(i) ?: continue

        when (enrollment.optString("status")) {
            "active" -> activeCount++
            "pending" -> pendingCount++
        }
    }

    // INDICADORES DO ALUNO
    addText(root, "Resumo da tua atividade", 19f, textColor, true)

    val metricsRow = LinearLayout(this).apply {
        orientation = LinearLayout.HORIZONTAL
    }

    fun createMetricCard(
        label: String,
        value: String
    ): LinearLayout {
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            ResponsiveUi.applyCardSpacing(this@MainActivity, this)
            background = roundedBackground(cardColor, 18)
        }

        addText(card, label, 12f, mutedColor)
        addText(card, value, 25f, accentColor, true)

        return card
    }

    val coursesMetric = createMetricCard(
        "Cursos disponíveis",
        courses.length().toString()
    )

    val enrollmentsMetric = createMetricCard(
        "Inscrições ativas",
        activeCount.toString()
    )

    metricsRow.addView(
        coursesMetric,
        LinearLayout.LayoutParams(
            0,
            LinearLayout.LayoutParams.WRAP_CONTENT,
            1f
        ).apply {
            marginEnd = ResponsiveUi.dp(this@MainActivity, 6)
        }
    )

    metricsRow.addView(
        enrollmentsMetric,
        LinearLayout.LayoutParams(
            0,
            LinearLayout.LayoutParams.WRAP_CONTENT,
            1f
        ).apply {
            marginStart = ResponsiveUi.dp(this@MainActivity, 6)
        }
    )

    root.addView(metricsRow)

    if (pendingCount > 0) {
        addText(
            root,
            "$pendingCount inscrição(ões) aguardam confirmação.",
            13f,
            accentColor,
            true
        )
    }

    // NAVEGAÇÃO PRINCIPAL
    addText(root, "Acesso rápido", 19f, textColor, true)

    addButton(root, "As minhas inscrições") {
        showMyEnrollments(enrollments)
    }

    addButton(root, "Aulas online") {
        loadSessions()
    }

    addButton(root, "Atualizar plataforma") {
        loadAcademy()
    }

    // CATÁLOGO DE CURSOS
    addText(root, "Explorar formações", 21f, textColor, true)

    addText(
        root,
        "Descobre os cursos disponíveis e escolhe a próxima formação.",
        13f,
        mutedColor
    )

    if (courses.length() == 0) {
        val emptyCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            ResponsiveUi.applyCardSpacing(this@MainActivity, this)
            background = roundedBackground(cardColor, 18)
        }

        addText(
            emptyCard,
            "Ainda não existem cursos publicados.",
            14f,
            mutedColor
        )

        root.addView(emptyCard)
    }

    for (i in 0 until courses.length()) {
        val course = courses.optJSONObject(i) ?: continue
        displayCourseCard(course, classes)
    }

    addText(
        root,
        "ALDAIR ONE ACADEMY",
        12f,
        mutedColor,
        true
    )

    addButton(root, "Terminar sessão") {
        logout()
    }
}

private fun displayCourseCard(
    course: JSONObject,
    classes: JSONArray
) {
    val card = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        ResponsiveUi.applyCardSpacing(this@MainActivity, this)
        background = roundedBackground(cardColor, 18)
    }

    val params = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
    ).apply {
        setMargins(
            0,
            ResponsiveUi.dp(this@MainActivity, 10),
            0,
            ResponsiveUi.dp(this@MainActivity, 10)
        )
    }

    root.addView(card, params)

    val title = course.optString("title", "Curso")
    val summary = course.optString("summary", "")
    val category = course.optString("category", "Formação")
    val level = course.optString("level", "beginner")

    val priceObject = course.optJSONObject("price") ?: JSONObject()
    val amount = priceObject.optDouble("amount", 0.0)
    val currency = priceObject.optString("currency", "AOA")

    addText(
        card,
        "FORMAÇÃO DISPONÍVEL",
        11f,
        accentColor,
        true
    )

    addText(card, title, 19f, textColor, true)

    if (summary.isNotBlank()) {
        addText(card, summary, 13f, mutedColor)
    }

    addText(
        card,
        "Categoria: $category",
        12f,
        mutedColor
    )

    addText(
        card,
        "Nível: ${translateLevel(level)}",
        12f,
        mutedColor
    )

    addText(
        card,
        if (amount <= 0) {
            "Gratuito"
        } else {
            formatPrice(amount, currency)
        },
        17f,
        accentColor,
        true
    )

    val courseId = course.optString("_id")
    var openClassesCount = 0

    for (i in 0 until classes.length()) {
        val classItem = classes.optJSONObject(i) ?: continue
        val courseRef = classItem.optJSONObject("course")
        val linkedCourseId = courseRef?.optString("_id").orEmpty()

        if (
            linkedCourseId == courseId &&
            classItem.optString("status") == "open"
        ) {
            openClassesCount++
        }
    }

    addText(
        card,
        if (openClassesCount > 0) {
            "$openClassesCount turma(s) com inscrições abertas"
        } else {
            "Sem turmas abertas neste momento"
        },
        12f,
        mutedColor
    )

    addButton(
        card,
        if (openClassesCount > 0) {
            "Explorar turmas"
        } else {
            "Consultar disponibilidade"
        }
    ) {
        if (openClassesCount > 0) {
            showCourseClasses(course, classes)
        } else {
            Toast.makeText(
                this,
                "Ainda não existem turmas abertas para este curso.",
                Toast.LENGTH_LONG
            ).show()
        }
    }
}

    private fun translateLevel(level: String): String {
        return when (level) {
            "beginner" -> "Iniciante"
            "intermediate" -> "Intermédio"
            "advanced" -> "Avançado"
            else -> level
        }
    }

    // =====================================================
    // TURMAS
    // =====================================================

    private fun showCourseClasses(course: JSONObject, classes: JSONArray) {
        createRoot()
        showHeader()

        addText(root, course.optString("title"), 22f, textColor, true)
        addText(root, "Turmas com inscrições abertas", 15f, mutedColor)

        val courseId = course.optString("_id")
        var found = false

        for (i in 0 until classes.length()) {
            val classItem = classes.optJSONObject(i) ?: continue
            val courseRef = classItem.optJSONObject("course")
            val linkedCourseId = courseRef?.optString("_id").orEmpty()

            if (linkedCourseId != courseId ||
                classItem.optString("status") != "open"
            ) continue

            found = true
            displayClassCard(course, classItem)
        }

        if (!found) {
            addText(root, "Não existem turmas abertas neste momento.", 14f, mutedColor)
        }

        addButton(root, "Voltar aos cursos") {
            loadAcademy()
        }
    }

    private fun displayClassCard(course: JSONObject, classItem: JSONObject) {
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(18, 16, 18, 16)
            background = roundedBackground(cardColor, 18)
        }

        val params = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        )
        params.setMargins(0, 12, 0, 12)
        root.addView(card, params)

        addText(card, classItem.optString("name", "Turma"), 18f, textColor, true)
        addText(card, classItem.optString("description", ""), 13f, mutedColor)

        val instructor = classItem.optJSONObject("instructor")
        addText(
            card,
            "Formador: ${instructor?.optString("name") ?: "A definir"}",
            13f,
            mutedColor
        )

        addText(
            card,
            "Modalidade: ${translateModality(classItem.optString("modality"))}",
            13f,
            mutedColor
        )

        addText(
            card,
            "Início: ${classItem.optString("startDate", "A definir").take(10)}",
            13f,
            mutedColor
        )

        val capacity = classItem.optInt("capacity", 0)
        addText(card, "Capacidade: $capacity vagas", 12f, mutedColor)

        addButton(card, "Inscrever-me") {
            selectedCourse = course
            selectedClass = classItem
            openEnrollment()
        }
    }

    private fun translateModality(value: String): String {
        return when (value) {
            "online" -> "Online"
            "in_person" -> "Presencial"
            "hybrid" -> "Híbrida"
            else -> value
        }
    }

    // =====================================================
    // INSCRIÇÃO E PAGAMENTO
    // =====================================================

    private fun openEnrollment() {
        val course = selectedCourse ?: return
        val classItem = selectedClass ?: return

        val price = course.optJSONObject("price") ?: JSONObject()
        val amount = price.optDouble("amount", 0.0)
        val currency = price.optString("currency", "AOA")

        if (amount <= 0) {
            submitEnrollment(JSONObject())
            return
        }

        createRoot()
        showHeader()

        addText(root, "Confirmar inscrição", 22f, textColor, true)
        addText(root, course.optString("title"), 17f, accentColor, true)
        addText(root, classItem.optString("name"), 14f, mutedColor)
        addText(root, "Valor: ${formatPrice(amount, currency)}", 18f, textColor, true)

        statusText = addText(root, "A carregar os dados de pagamento...", 13f, mutedColor)

        apiRequest("/academy/payment-settings") { success, json, _ ->
            runOnUiThread {
                if (!success) {
                    statusText.text = json.optString(
                        "message",
                        "Não foi possível carregar os dados de pagamento."
                    )
                    return@runOnUiThread
                }

                paymentSettings = json.optJSONObject("settings") ?: JSONObject()
                displayPaymentForm(amount, currency)
            }
        }
    }

    private fun displayPaymentForm(amount: Double, currency: String) {
        createRoot()
        showHeader()

        addText(root, "Pagamento da inscrição", 22f, textColor, true)
        addText(root, "Valor: ${formatPrice(amount, currency)}", 17f, accentColor, true)

        val multicaixa = paymentSettings.optJSONObject("multicaixaExpress")
            ?: JSONObject()
        val bfa = paymentSettings.optJSONObject("bfa") ?: JSONObject()

        addText(root, "Multicaixa Express", 17f, textColor, true)
        addText(
            root,
            "Número: ${multicaixa.optString("number", "Não configurado")}",
            14f,
            mutedColor
        )
        addText(
            root,
            "Titular: ${multicaixa.optString("holder", "Não configurado")}",
            14f,
            mutedColor
        )

        addText(root, "Transferência BFA", 17f, textColor, true)
        addText(
            root,
            "Titular: ${bfa.optString("holder", "Não configurado")}",
            14f,
            mutedColor
        )
        addText(
            root,
            "Conta: ${bfa.optString("account", "Não configurada")}",
            14f,
            mutedColor
        )
        addText(
            root,
            "IBAN: ${bfa.optString("iban", "Não configurado")}",
            14f,
            mutedColor
        )

        val instructions = paymentSettings.optString("instructions")
        if (instructions.isNotBlank()) {
            addText(root, instructions, 13f, mutedColor)
        }

        addText(root, "Método de pagamento", 16f, textColor, true)

        val radioGroup = RadioGroup(this).apply {
            orientation = RadioGroup.VERTICAL
        }

        val mcRadio = RadioButton(this).apply {
            text = "Multicaixa Express"
            setTextColor(textColor)
            id = 1
            isChecked = true
        }

        val bfaRadio = RadioButton(this).apply {
            text = "Transferência BFA"
            setTextColor(textColor)
            id = 2
        }

        radioGroup.addView(mcRadio)
        radioGroup.addView(bfaRadio)
        root.addView(radioGroup)

        radioGroup.setOnCheckedChangeListener { _, checkedId ->
            selectedPaymentMethod = if (checkedId == 2) {
                "bfa_transfer"
            } else {
                "multicaixa_express"
            }
        }

        val proofLabel = addText(
            root,
            "Ainda não selecionaste um comprovativo.",
            13f,
            mutedColor
        )

        addButton(root, "Selecionar comprovativo") {
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "*/*"
                putExtra(
                    Intent.EXTRA_MIME_TYPES,
                    arrayOf(
                        "application/pdf",
                        "image/jpeg",
                        "image/png"
                    )
                )
            }
            startActivityForResult(intent, filePicker)
        }

        statusText = addText(root, "", 13f, mutedColor)

        addButton(root, "Enviar inscrição e comprovativo") {
            if (proofBase64.isNullOrBlank()) {
                statusText.text = "Seleciona primeiro o comprovativo."
                return@addButton
            }

            val confirmed = CheckBox(this).apply {
                text = "Confirmo que já realizei o pagamento."
                setTextColor(textColor)
            }

            // A confirmação é apresentada antes do envio.
            val dialog = android.app.AlertDialog.Builder(this)
                .setTitle("Confirmação do pagamento")
                .setMessage("Confirmas que já realizaste o pagamento de ${formatPrice(amount, currency)}?")
                .setNegativeButton("Ainda não") { d, _ -> d.dismiss() }
                .setPositiveButton("Sim, já paguei") { _, _ ->
                    val body = JSONObject().apply {
                        put("paymentConfirmed", true)
                        put("paymentMethod", selectedPaymentMethod)
                        put("proof", JSONObject().apply {
                            put("originalName", proofName)
                            put("mimeType", proofMime)
                            put("data", proofBase64)
                        })
                    }
                    submitEnrollment(body)
                }
                .create()

            dialog.show()
        }

        addButton(root, "Voltar") {
            loadAcademy()
        }
    }

    override fun onActivityResult(
        requestCode: Int,
        resultCode: Int,
        data: Intent?
    ) {
        super.onActivityResult(requestCode, resultCode, data)

        if (requestCode != filePicker || resultCode != RESULT_OK) return

        val uri: Uri = data?.data ?: return

        try {
            val bytes = contentResolver.openInputStream(uri)?.use {
                it.readBytes()
            } ?: throw Exception("Não foi possível ler o ficheiro.")

            if (bytes.isEmpty() || bytes.size > 5 * 1024 * 1024) {
                Toast.makeText(
                    this,
                    "O ficheiro deve ter até 5 MB.",
                    Toast.LENGTH_LONG
                ).show()
                return
            }

            val mime = contentResolver.getType(uri)
                ?: when (uri.toString().lowercase()) {
                    else -> {
                        val name = getFileName(uri).lowercase()
                        when {
                            name.endsWith(".pdf") -> "application/pdf"
                            name.endsWith(".jpg") || name.endsWith(".jpeg") -> "image/jpeg"
                            name.endsWith(".png") -> "image/png"
                            else -> ""
                        }
                    }
                }

            if (mime !in listOf("application/pdf", "image/jpeg", "image/png")) {
                Toast.makeText(
                    this,
                    "Formato não permitido. Usa PDF, JPG ou PNG.",
                    Toast.LENGTH_LONG
                ).show()
                return
            }

            proofName = getFileName(uri)
            proofMime = mime
            proofBase64 = Base64.encodeToString(bytes, Base64.NO_WRAP)

            Toast.makeText(
                this,
                "Comprovativo selecionado: $proofName",
                Toast.LENGTH_LONG
            ).show()

            displayPaymentForm(
                selectedCourse?.optJSONObject("price")?.optDouble("amount", 0.0) ?: 0.0,
                selectedCourse?.optJSONObject("price")?.optString("currency", "AOA") ?: "AOA"
            )

        } catch (e: Exception) {
            Toast.makeText(
                this,
                "Erro ao carregar o comprovativo: ${e.message}",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    private fun getFileName(uri: Uri): String {
        var name = "comprovativo"

        contentResolver.query(uri, null, null, null, null)?.use { cursor ->
            val index = cursor.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME)
            if (cursor.moveToFirst() && index >= 0) {
                name = cursor.getString(index) ?: name
            }
        }

        return name
    }

    private fun submitEnrollment(body: JSONObject) {
        val classId = selectedClass?.optString("_id")

        if (classId.isNullOrBlank()) return

        createRoot()
        showHeader()

        addText(root, "A enviar inscrição...", 20f, textColor, true)
        statusText = addText(root, "A comunicar com a Academy...", 13f, mutedColor)

        apiRequest(
            "/academy/classes/$classId/enroll",
            method = "POST",
            body = body
        ) { success, json, _ ->
            runOnUiThread {
                if (success) {
                    proofName = null
                    proofMime = null
                    proofBase64 = null

                    createRoot()
                    showHeader()
                    addText(root, "Pedido enviado!", 23f, accentColor, true)
                    addText(
                        root,
                        json.optString("message", "A tua inscrição foi processada."),
                        15f,
                        textColor
                    )

                    addButton(root, "Ver as minhas inscrições") {
                        loadMyEnrollments()
                    }

                    addButton(root, "Voltar à Academy") {
                        loadAcademy()
                    }
                } else {
                    statusText.text = json.optString(
                        "message",
                        "Não foi possível concluir a inscrição."
                    )
                    addButton(root, "Tentar novamente") {
                        openEnrollment()
                    }
                    addButton(root, "Voltar à Academy") {
                        loadAcademy()
                    }
                }
            }
        }
    }

    // =====================================================
    // MINHAS INSCRIÇÕES
    // =====================================================

    private fun loadMyEnrollments() {
        createRoot()
        showHeader()

        addText(root, "As minhas inscrições", 22f, textColor, true)
        statusText = addText(root, "A carregar inscrições...", 13f, mutedColor)

        apiRequest("/academy/enrollments") { success, json, _ ->
            runOnUiThread {
                if (!success) {
                    statusText.text = json.optString(
                        "message",
                        "Não foi possível carregar as inscrições."
                    )
                    return@runOnUiThread
                }

                showMyEnrollments(
                    json.optJSONArray("enrollments") ?: JSONArray()
                )
            }
        }
    }

    
private fun showMyEnrollments(enrollments: JSONArray) {
    createRoot()
    showHeader()

    addText(root, "As minhas inscrições", 22f, textColor, true)
    addText(
        root,
        "Acompanha o estado das tuas formações e o teu progresso.",
        13f,
        mutedColor
    )

    if (enrollments.length() == 0) {
        val emptyCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(
                ResponsiveUi.dp(this@MainActivity, 18),
                ResponsiveUi.dp(this@MainActivity, 18),
                ResponsiveUi.dp(this@MainActivity, 18),
                ResponsiveUi.dp(this@MainActivity, 18)
            )
            background = roundedBackground(cardColor, 18)
        }

        root.addView(
            emptyCard,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                setMargins(0, ResponsiveUi.dp(this@MainActivity, 16), 0, 0)
            }
        )

        addText(
            emptyCard,
            "Ainda não tens inscrições.",
            16f,
            textColor,
            true
        )

        addText(
            emptyCard,
            "Consulta os cursos disponíveis na Academy e escolhe a tua próxima formação.",
            13f,
            mutedColor
        )
    }

    for (i in 0 until enrollments.length()) {
        val enrollment = enrollments.optJSONObject(i) ?: continue
        val course = enrollment.optJSONObject("course")
        val classItem = enrollment.optJSONObject("class")
        val payment = enrollment.optJSONObject("payment")

        val enrollmentStatus = enrollment.optString("status")
        val paymentStatus = payment?.optString("status") ?: ""

        val percentage = (
            enrollment.optJSONObject("progress")
                ?.optInt("percentage", 0) ?: 0
            ).coerceIn(0, 100)

        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(
                ResponsiveUi.dp(this@MainActivity, 18),
                ResponsiveUi.dp(this@MainActivity, 18),
                ResponsiveUi.dp(this@MainActivity, 18),
                ResponsiveUi.dp(this@MainActivity, 18)
            )
            background = roundedBackground(cardColor, 18)
        }

        root.addView(
            card,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                setMargins(
                    0,
                    ResponsiveUi.dp(this@MainActivity, 10),
                    0,
                    ResponsiveUi.dp(this@MainActivity, 10)
                )
            }
        )

        addText(
            card,
            course?.optString("title") ?: "Curso",
            18f,
            textColor,
            true
        )

        addText(
            card,
            "Turma: ${classItem?.optString("name") ?: "—"}",
            13f,
            mutedColor
        )

        addText(
            card,
            "Estado da inscrição",
            12f,
            mutedColor
        )

        addText(
            card,
            translateEnrollmentStatus(enrollmentStatus),
            15f,
            accentColor,
            true
        )

        addText(
            card,
            "Pagamento: ${translatePaymentStatus(paymentStatus)}",
            13f,
            mutedColor
        )

        val progressHeader = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = android.view.Gravity.CENTER_VERTICAL
        }

        card.addView(
            progressHeader,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = ResponsiveUi.dp(this@MainActivity, 18)
            }
        )

        addText(
            progressHeader,
            "Progresso da formação",
            13f,
            textColor,
            true
        )

        val percentageText = TextView(this).apply {
            text = "$percentage%"
            textSize = 13f
            setTextColor(accentColor)
            setTypeface(null, android.graphics.Typeface.BOLD)
        }

        progressHeader.addView(
            percentageText,
            LinearLayout.LayoutParams(
                0,
                LinearLayout.LayoutParams.WRAP_CONTENT,
                1f
            ).apply {
                gravity = android.view.Gravity.END
            }
        )

        val progressBar = ProgressBar(
            this,
            null,
            android.R.attr.progressBarStyleHorizontal
        ).apply {
            max = 100
            progress = percentage
        }

        card.addView(
            progressBar,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                ResponsiveUi.dp(this@MainActivity, 8)
            ).apply {
                topMargin = ResponsiveUi.dp(this@MainActivity, 8)
                bottomMargin = ResponsiveUi.dp(this@MainActivity, 8)
            }
        )

        addText(
            card,
            when {
                enrollmentStatus == "completed" ->
                    "Parabéns! Formação concluída."
                enrollmentStatus == "active" && percentage > 0 ->
                    "Continua assim! Estás a avançar na formação."
                enrollmentStatus == "active" ->
                    "A tua formação está pronta para começar."
                enrollmentStatus == "pending" ->
                    "Aguarda a confirmação da inscrição para começares."
                else ->
                    "Consulta o estado da tua inscrição."
            },
            12f,
            mutedColor
        )
        
   
val courseId = course?.optString("_id").orEmpty()
val enrollmentId = enrollment.optString("_id")
val courseTitle = course?.optString("title") ?: "Curso"

val completedLessons = enrollment
    .optJSONObject("progress")
    ?.optJSONArray("completedLessons") ?: JSONArray()

val classId = classItem?.optString("_id").orEmpty()
val className = classItem?.optString("name") ?: "Turma"

if (
    courseId.isNotBlank() &&
    (enrollmentStatus == "active" ||
     enrollmentStatus == "completed")
) {
    addButton(card, "Abrir conteúdo do curso") {
        loadCourseContent(
            courseId,
            enrollmentId,
            courseTitle,
            completedLessons
        )
    }

    if (classId.isNotBlank()) {
        addButton(card, "Materiais da turma") {
            loadClassMaterials(
                classId,
                className
            )
        }

        addButton(card, "Meus certificados") {
            loadMyCertificates(
                classId,
                className
            )
        }
    }
}


    }

    addButton(root, "Voltar à Academy") {
        loadAcademy()
    }
}

 private fun loadClassMaterials(
    classId: String,
    className: String
) {
    createRoot()
    showHeader()

    addText(root, "Materiais da turma", 23f, textColor, true)
    addText(root, className, 14f, mutedColor)

    statusText = addText(
        root,
        "A carregar materiais...",
        13f,
        mutedColor
    )

    apiRequest("/academy/classes/$classId/materials") {
        success, json, _ ->

        runOnUiThread {
            if (!success) {
                statusText.text = json.optString(
                    "message",
                    "Não foi possível carregar os materiais."
                )
                return@runOnUiThread
            }

            displayClassMaterials(
                json.optJSONArray("materials") ?: JSONArray(),
                className
            )
        }
    }
}
private fun displayClassMaterials(
    materials: JSONArray,
    className: String
) {
    createRoot()
    showHeader()

    addText(root, "Materiais da turma", 23f, textColor, true)
    addText(root, className, 14f, mutedColor)

    if (materials.length() == 0) {
        addText(
            root,
            "Ainda não existem materiais disponíveis nesta turma.",
            14f,
            mutedColor
        )
    }

    for (i in 0 until materials.length()) {
        val material = materials.optJSONObject(i) ?: continue

        val materialId = material.optString("_id")
        val title = material.optString("title", "Material")
        val description = material.optString("description")
        val originalName = material.optString("originalName")
        val mimeType = material.optString("mimeType")
        val type = material.optString("type")
        val size = material.optLong("size", 0L)

        val typeLabel = when (type) {
            "course" -> "Material do curso"
            "lesson" -> "Material da aula"
            "certificate" -> "Certificado"
            else -> "Material"
        }

        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(18, 16, 18, 16)
            background = roundedBackground(cardColor, 18)
        }

        root.addView(
            card,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                setMargins(0, 12, 0, 12)
            }
        )

        addText(card, title, 17f, textColor, true)
        addText(card, typeLabel, 12f, accentColor, true)

        if (description.isNotBlank()) {
            addText(card, description, 13f, mutedColor)
        }

        if (originalName.isNotBlank()) {
            addText(card, "Ficheiro: $originalName", 12f, mutedColor)
        }

        val sizeLabel = if (size >= 1024 * 1024) {
            String.format(
                Locale.getDefault(),
                "%.2f MB",
                size / (1024.0 * 1024.0)
            )
        } else {
            "${size / 1024} KB"
        }

        addText(
            card,
            "Tamanho: $sizeLabel",
            12f,
            mutedColor
        )

        if (materialId.isNotBlank()) {
            addButton(card, "Abrir / descarregar") {
                downloadClassMaterial(
                    materialId,
                    originalName,
                    mimeType
                )
            }
        }
    }

    addButton(root, "Voltar às inscrições") {
        loadMyEnrollments()
    }
}

private fun loadMyCertificates(
    classId: String,
    className: String
) {
    createRoot()
    showHeader()

    addText(
        root,
        "Meus certificados",
        23f,
        textColor,
        true
    )

    addText(
        root,
        className,
        14f,
        mutedColor
    )

    statusText = addText(
        root,
        "A carregar certificados...",
        13f,
        mutedColor
    )

    apiRequest("/academy/classes/$classId/materials") {
        success, json, _ ->

        runOnUiThread {
            if (!success) {
                statusText.text = json.optString(
                    "message",
                    "Não foi possível carregar os certificados."
                )
                return@runOnUiThread
            }

            val materials = json.optJSONArray("materials")
                ?: JSONArray()

            val certificates = JSONArray()

            for (i in 0 until materials.length()) {
                val material = materials.optJSONObject(i)
                    ?: continue

                if (
                    material.optString("type") == "certificate"
                ) {
                    certificates.put(material)
                }
            }

            displayMyCertificates(
                certificates,
                className
            )
        }
    }
}

private fun displayMyCertificates(
    certificates: JSONArray,
    className: String
) {
    createRoot()
    showHeader()

    addText(
        root,
        "Meus certificados",
        23f,
        textColor,
        true
    )

    addText(
        root,
        className,
        14f,
        mutedColor
    )

    if (certificates.length() == 0) {
        addText(
            root,
            "Ainda não tens certificados disponíveis nesta turma.",
            14f,
            mutedColor
        )
    }

    for (i in 0 until certificates.length()) {
        val certificate = certificates.optJSONObject(i)
            ?: continue

        val certificateId = certificate.optString("_id")
        val title = certificate.optString(
            "title",
            "Certificado"
        )
        val description = certificate.optString("description")
        val originalName = certificate.optString("originalName")
        val mimeType = certificate.optString("mimeType")

        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(18, 16, 18, 16)
            background = roundedBackground(cardColor, 18)
        }

        root.addView(
            card,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                setMargins(0, 12, 0, 12)
            }
        )

        addText(
            card,
            title,
            17f,
            textColor,
            true
        )

        addText(
            card,
            "Certificado disponível",
            12f,
            accentColor,
            true
        )

        if (description.isNotBlank()) {
            addText(
                card,
                description,
                13f,
                mutedColor
            )
        }

        if (originalName.isNotBlank()) {
            addText(
                card,
                "Ficheiro: $originalName",
                12f,
                mutedColor
            )
        }

        if (certificateId.isNotBlank()) {
            addButton(card, "Abrir certificado") {
                downloadClassMaterial(
                    certificateId,
                    originalName,
                    mimeType
                )
            }
        }
    }

    addButton(root, "Voltar às inscrições") {
        loadMyEnrollments()
    }
}

private fun downloadClassMaterial(
    materialId: String,
    originalName: String,
    mimeType: String
) {
    Toast.makeText(
        this,
        "A preparar o ficheiro...",
        Toast.LENGTH_SHORT
    ).show()

    apiRequest("/academy/materials/$materialId/file") {
        success, json, _ ->

        runOnUiThread {
            if (!success) {
                Toast.makeText(
                    this,
                    json.optString(
                        "message",
                        "Não foi possível descarregar o ficheiro."
                    ),
                    Toast.LENGTH_LONG
                ).show()
                return@runOnUiThread
            }

            try {
                val fileData = json
                    .optJSONObject("file")
                    ?.optString("data")
                    .orEmpty()

                if (fileData.isBlank()) {
                    throw Exception("Ficheiro vazio.")
                }

                val bytes = Base64.decode(
                    fileData,
                    Base64.DEFAULT
                )

                val directory = File(cacheDir, "materials")

                if (!directory.exists()) {
                    directory.mkdirs()
                }

                val safeName = originalName
                    .ifBlank { "material_$materialId" }
                    .replace(
                        Regex("[^A-Za-z0-9._-]"),
                        "_"
                    )

                val outputFile = File(directory, safeName)

                FileOutputStream(outputFile).use {
                    it.write(bytes)
                }

                val uri = FileProvider.getUriForFile(
                    this,
                    "$packageName.fileprovider",
                    outputFile
                )

                val intent = Intent(
                    Intent.ACTION_VIEW
                ).apply {
                    setDataAndType(
                        uri,
                        mimeType.ifBlank {
                            "application/octet-stream"
                        }
                    )

                    addFlags(
                        Intent.FLAG_GRANT_READ_URI_PERMISSION
                    )
                }

                startActivity(
                    Intent.createChooser(
                        intent,
                        "Abrir material"
                    )
                )

            } catch (e: Exception) {
                Toast.makeText(
                    this,
                    "Não foi possível abrir o ficheiro. Verifica se tens uma aplicação compatível instalada.",
                    Toast.LENGTH_LONG
                ).show()
            }
        }
    }
}
private fun loadCourseContent(
    courseId: String,
    enrollmentId: String,
    courseTitle: String,
    completedLessons: JSONArray
) {
    createRoot()
    showHeader()

    addText(root, courseTitle, 22f, textColor, true)
    statusText = addText(
        root,
        "A carregar o conteúdo da formação...",
        13f,
        mutedColor
    )

    apiRequest("/academy/courses/$courseId") { success, json, _ ->
        runOnUiThread {
            if (!success) {
                statusText.text = json.optString(
                    "message",
                    "Não foi possível carregar o curso."
                )
                addButton(root, "Voltar às inscrições") {
                    loadMyEnrollments()
                }
                return@runOnUiThread
            }

            val course = json.optJSONObject("course")

            if (course == null) {
                statusText.text = "Conteúdo do curso indisponível."
                return@runOnUiThread
            }

            displayCourseContent(
    course,
    enrollmentId,
    completedLessons
)
        }
    }
}

private fun displayCourseContent(
    course: JSONObject,
    enrollmentId: String,
    completedLessons: JSONArray
) {
    val completedLessonIds = mutableSetOf<String>()

for (i in 0 until completedLessons.length()) {
    completedLessonIds.add(completedLessons.optString(i))
}
    createRoot()
    showHeader()

    addText(
        root,
        course.optString("title", "Formação"),
        23f,
        textColor,
        true
    )

    addText(
        root,
        course.optString("description", ""),
        14f,
        mutedColor
    )

    val modules = course.optJSONArray("modules") ?: JSONArray()

    var totalLessons = 0
    var publishedLessons = 0

    for (i in 0 until modules.length()) {
        val module = modules.optJSONObject(i) ?: continue
        val lessons = module.optJSONArray("lessons") ?: JSONArray()

        totalLessons += lessons.length()

        for (j in 0 until lessons.length()) {
            val lesson = lessons.optJSONObject(j) ?: continue
            if (lesson.optBoolean("isPublished")) {
                publishedLessons++
            }
        }
    }

    addText(
        root,
        "$publishedLessons aulas publicadas",
        14f,
        accentColor,
        true
    )

    if (modules.length() == 0 || publishedLessons == 0) {
        addText(
            root,
            "Ainda não existem aulas publicadas nesta formação.",
            14f,
            mutedColor
        )
    }

    for (i in 0 until modules.length()) {
        val module = modules.optJSONObject(i) ?: continue
        val lessons = module.optJSONArray("lessons") ?: JSONArray()

        val moduleCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(
                ResponsiveUi.dp(this@MainActivity, 16),
                ResponsiveUi.dp(this@MainActivity, 16),
                ResponsiveUi.dp(this@MainActivity, 16),
                ResponsiveUi.dp(this@MainActivity, 16)
            )
            background = roundedBackground(cardColor, 18)
        }

        root.addView(
            moduleCard,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                setMargins(
                    0,
                    ResponsiveUi.dp(this@MainActivity, 10),
                    0,
                    ResponsiveUi.dp(this@MainActivity, 10)
                )
            }
        )

        addText(
            moduleCard,
            module.optString("title", "Módulo ${i + 1}"),
            18f,
            textColor,
            true
        )

        val moduleDescription = module.optString("description")

        if (moduleDescription.isNotBlank()) {
            addText(
                moduleCard,
                moduleDescription,
                13f,
                mutedColor
            )
        }

        for (j in 0 until lessons.length()) {
            val lesson = lessons.optJSONObject(j) ?: continue

            if (!lesson.optBoolean("isPublished")) {
                continue
            }

            val lessonId = lesson.optString("_id")
            val isCompleted = completedLessonIds.contains(lessonId)
            val lessonTitle = lesson.optString(
                "title",
                "Aula ${j + 1}"
            )

            val contentType = lesson.optString("contentType", "text")
            val contentUrl = lesson.optString("contentUrl")
            val duration = lesson.optInt("durationMinutes", 0)

            val lessonCard = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(
                    ResponsiveUi.dp(this@MainActivity, 12),
                    ResponsiveUi.dp(this@MainActivity, 12),
                    ResponsiveUi.dp(this@MainActivity, 12),
                    ResponsiveUi.dp(this@MainActivity, 12)
                )
                background = roundedBackground(
                    backgroundColor,
                    12
                )
            }

            moduleCard.addView(
                lessonCard,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply {
                    topMargin = ResponsiveUi.dp(
                        this@MainActivity,
                        10
                    )
                }
            )

            addText(
                lessonCard,
                lessonTitle,
                15f,
                textColor,
                true
            )

            val lessonDescription = lesson.optString("description")

            if (lessonDescription.isNotBlank()) {
                addText(
                    lessonCard,
                    lessonDescription,
                    13f,
                    mutedColor
                )
            }

            addText(
                lessonCard,
                "Tipo: $contentType${if (duration > 0) " • $duration min" else ""}",
                12f,
                mutedColor
            )

            if (contentType == "text" && contentUrl.isNotBlank()) {
                addText(
                    lessonCard,
                    contentUrl,
                    14f,
                    textColor
                )
            } else if (contentUrl.isNotBlank()) {
                addButton(lessonCard, "Abrir conteúdo") {
                    try {
                        val intent = Intent(
                            Intent.ACTION_VIEW,
                            Uri.parse(contentUrl)
                        )
                        startActivity(intent)
                    } catch (e: Exception) {
                        Toast.makeText(
                            this,
                            "Não foi possível abrir este conteúdo.",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                }
            }

            if (lessonId.isNotBlank()) {
    if (isCompleted) {
        addText(
            lessonCard,
            "✓ Aula concluída",
            13f,
            Color.rgb(46, 125, 50),
            true
        )
    } else {
        addButton(
            lessonCard,
            "Marcar aula como concluída"
        ) {
            completeCourseLesson(
                enrollmentId,
                lessonId,
                course.optString("_id"),
                course.optString("title", "Formação"),
                completedLessons
            )
        }
    }
}
        }
    }

    addButton(root, "Voltar às inscrições") {
        loadMyEnrollments()
    }
}


private fun completeCourseLesson(
    enrollmentId: String,
    lessonId: String,
    courseId: String,
    courseTitle: String,
    completedLessons: JSONArray
) {
    val body = JSONObject().apply {
        put("lessonId", lessonId)
    }

    apiRequest(
        "/academy/enrollments/$enrollmentId/progress",
        "PATCH",
        body
    ) { success, json, _ ->
        runOnUiThread {
            if (!success) {
                Toast.makeText(
                    this,
                    json.optString(
                        "message",
                        "Não foi possível atualizar o progresso."
                    ),
                    Toast.LENGTH_LONG
                ).show()
                return@runOnUiThread
            }

            val progress = json.optJSONObject("progress")
            val percentage = progress?.optInt("percentage", 0) ?: 0

            Toast.makeText(
                this,
                "Progresso atualizado: $percentage%",
                Toast.LENGTH_LONG
            ).show()

            if (progress?.optBoolean("completed") == true) {
                loadMyEnrollments()
                return@runOnUiThread
            }

            val updatedCompletedLessons = JSONArray()
            var lessonAlreadyRecorded = false

            for (i in 0 until completedLessons.length()) {
                val completedLessonId = completedLessons.optString(i)
                updatedCompletedLessons.put(completedLessonId)

                if (completedLessonId == lessonId) {
                    lessonAlreadyRecorded = true
                }
            }

            if (!lessonAlreadyRecorded) {
                updatedCompletedLessons.put(lessonId)
            }

            loadCourseContent(
                courseId,
                enrollmentId,
                courseTitle,
                updatedCompletedLessons
            )
        }
    }
}

    private fun translateEnrollmentStatus(value: String): String {
        return when (value) {
            "pending" -> "Pendente de confirmação"
            "active" -> "Ativa"
            "completed" -> "Concluída"
            "cancelled" -> "Cancelada"
            else -> value
        }
    }

    private fun translatePaymentStatus(value: String): String {
        return when (value) {
            "pending" -> "A aguardar verificação"
            "paid" -> "Pago"
            "not_required" -> "Não aplicável"
            "failed" -> "Falhou"
            "refunded" -> "Reembolsado"
            else -> value
        }
    }

    // =====================================================
    // AULAS ONLINE
    // =====================================================

    private fun loadSessions() {
        createRoot()
        showHeader()

        addText(root, "As tuas aulas online", 20f, textColor, true)
        statusText = addText(root, "A carregar as aulas...", 13f, mutedColor)

        apiRequest("/academy/live-sessions") { success, json, _ ->
            runOnUiThread {
                if (!success) {
                    statusText.text = json.optString(
                        "message",
                        "Não foi possível carregar as aulas."
                    )
                    return@runOnUiThread
                }

                displaySessions(json.optJSONArray("sessions") ?: JSONArray())
            }
        }
    }

    private fun displaySessions(sessions: JSONArray) {
        createRoot()
        showHeader()

        addText(root, "As tuas aulas online", 20f, textColor, true)

        if (sessions.length() == 0) {
            addText(
                root,
                "Ainda não existem aulas disponíveis.",
                14f,
                mutedColor
            )
        }

        for (i in 0 until sessions.length()) {
            val session = sessions.optJSONObject(i) ?: continue
            val title = session.optString("title", "Aula online")
            val status = session.optString("status", "scheduled")

            val card = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(18, 16, 18, 16)
                background = roundedBackground(cardColor, 18)
            }

            val params = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            params.setMargins(0, 12, 0, 12)
            root.addView(card, params)

            addText(card, title, 17f, textColor, true)
            addText(
                card,
                "Estado: ${translateSessionStatus(status)}",
                13f,
                mutedColor
            )

            if (status == "live") {
                addButton(card, "Entrar na sala") {
                    val id = session.optString("_id")
                    if (id.isNotBlank()) requestRoomAccess(id)
                }
            }
        }

        addButton(root, "Voltar à Academy") { loadAcademy() }
        addButton(root, "Atualizar aulas") { loadSessions() }
    }

    private fun translateSessionStatus(status: String): String {
        return when (status) {
            "scheduled" -> "Agendada"
            "live" -> "Em direto"
            "completed" -> "Concluída"
            "cancelled" -> "Cancelada"
            else -> status
        }
    }

    private fun requestRoomAccess(sessionId: String) {
        val intent = Intent(this, LiveClassActivity::class.java)
        intent.putExtra("sessionId", sessionId)
        startActivity(intent)
    }

    // =====================================================
    // LOGOUT
    // =====================================================

    private fun logout() {
        val request = Request.Builder()
            .url("$apiBase/auth/logout")
            .header("Authorization", "Bearer ${accessToken.orEmpty()}")
            .post(
                ByteArray(0).toRequestBody(
                    "application/json".toMediaType()
                )
            )
            .build()

        client.newCall(request).enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                runOnUiThread {
                    clearLocalSession()
                    showLogin()
                }
            }

            override fun onResponse(call: Call, response: Response) {
                response.close()
                runOnUiThread {
                    clearLocalSession()
                    showLogin()
                }
            }
        })
    }

    private fun clearLocalSession() {
        preferences().edit().remove("token").apply()
        accessToken = null
        pendingEmail = null
    }
}
