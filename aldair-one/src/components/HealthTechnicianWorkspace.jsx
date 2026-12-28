import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import {
  FlaskConical,
  RefreshCw,
  MapPin,
  Phone,
  CalendarDays,
  Clock,
  CheckCircle2,
  Truck,
  ClipboardList,
  AlertCircle,
  PackageCheck,
  Navigation,
  LocateFixed,
  ExternalLink,
  Radio,
  Crosshair,
  Timer,
  Route
} from "lucide-react";

import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  ZoomControl,
  Polyline,
  useMap
} from "react-leaflet";

import L from "leaflet";
import "leaflet/dist/leaflet.css";

import { healthLaboratoryAPI } from "../services/api";
import "./HealthTechnicianWorkspace.css";

const STATUS_LABELS = {
  technician_assigned: "Tarefa atribuída",
  on_the_way: "A caminho",
  collected: "Amostra recolhida",
  processing: "Em processamento"
};

const NEXT_STATUS = {
  technician_assigned: {
    value: "on_the_way",
    label: "Iniciar deslocação"
  },
  on_the_way: {
    value: "collected",
    label: "Confirmar recolha"
  },
  collected: {
    value: "processing",
    label: "Enviar para processamento"
  }
};

const ACTIVE_LOCATION_STATUSES = [
  "technician_assigned",
  "on_the_way"
];

function isValidCoordinates(latitude, longitude) {
  const lat = Number(latitude);
  const lon = Number(longitude);

  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180
  );
}

function formatDate(value) {
  if (!value) return "Não definido";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Não definido";
  }

  return new Intl.DateTimeFormat("pt-AO", {
    timeZone: "Africa/Luanda",
    dateStyle: "long"
  }).format(date);
}

function formatDateTime(value) {
  if (!value) return "Ainda não recebida";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Ainda não recebida";
  }

  return new Intl.DateTimeFormat("pt-AO", {
    timeZone: "Africa/Luanda",
    dateStyle: "short",
    timeStyle: "medium"
  }).format(date);
}

function formatAddress(address) {
  if (!address) return "Morada não indicada";

  if (typeof address === "string") {
    return address;
  }

  return [
    address.street,
    address.neighborhood,
    address.municipality,
    address.province
  ]
    .filter(Boolean)
    .join(", ") || "Morada não indicada";
}

function getMapUrls(latitude, longitude) {
  return {
    directions: `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`
  };
}

/* ==========================================
   MARCADOR PERSONALIZADO DO PACIENTE
========================================== */

const patientIcon = L.divIcon({
  className: "htw-patient-marker-wrapper",
  html: `
    <div class="htw-patient-marker">
      <span class="htw-patient-marker-pulse"></span>
      <span class="htw-patient-marker-core">
        <span class="htw-patient-marker-symbol">+</span>
      </span>
    </div>
  `,
  iconSize: [42, 42],
  iconAnchor: [21, 21],
  popupAnchor: [0, -22]
});

/* ==========================================
   MARCADOR PERSONALIZADO DO TÉCNICO
========================================== */

const technicianIcon = L.divIcon({
  className: "htw-technician-marker-wrapper",
  html: `
    <div class="htw-technician-marker">
      <span class="htw-technician-marker-core">
        <span>➤</span>
      </span>
    </div>
  `,
  iconSize: [46, 46],
  iconAnchor: [23, 23],
  popupAnchor: [0, -23]
});

/* ==========================================
   ENQUADRAMENTO AUTOMÁTICO DO MAPA
========================================== */

function RouteMapViewport({ patient, technician }) {
  const map = useMap();

  useEffect(() => {
    if (!patient || !isValidCoordinates(patient[0], patient[1])) {
      return;
    }

    if (
      !technician ||
      !isValidCoordinates(technician[0], technician[1])
    ) {
      map.setView(
        patient,
        Math.max(map.getZoom(), 16),
        { animate: true }
      );

      return;
    }

    const bounds = L.latLngBounds([
      patient,
      technician
    ]);

    map.fitBounds(bounds, {
      padding: [55, 55],
      maxZoom: 16,
      animate: true,
      duration: 0.6
    });
  }, [
    map,
    patient?.[0],
    patient?.[1],
    technician?.[0],
    technician?.[1]
  ]);

  return null;
}

/* ==========================================
   MAPA DA LOCALIZAÇÃO DO PACIENTE
   COM LINHA ENTRE PACIENTE E TÉCNICO
========================================== */

function PatientLocationMap({
  latitude,
  longitude,
  taskId,
  technicianPosition
}) {
  const patientLat = Number(latitude);
  const patientLon = Number(longitude);

  const technicianLat = Number(
    technicianPosition?.latitude
  );

  const technicianLon = Number(
    technicianPosition?.longitude
  );

  const hasPatientPosition = isValidCoordinates(
    patientLat,
    patientLon
  );

  const hasTechnicianPosition = isValidCoordinates(
    technicianLat,
    technicianLon
  );

  const center = [
    patientLat,
    patientLon
  ];

  const technicianCenter = hasTechnicianPosition
    ? [technicianLat, technicianLon]
    : null;

  const routePositions =
    hasPatientPosition && hasTechnicianPosition
      ? [
          technicianCenter,
          center
        ]
      : [];

  if (!hasPatientPosition) {
    return (
      <div className="htw-location-waiting">
        <AlertCircle size={18} />
        <div>
          <strong>Coordenadas inválidas</strong>
          <span>
            Não foi possível apresentar a localização no mapa.
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="htw-map-shell">
      <div className="htw-map-topbar">
        <div className="htw-map-brand">
          <span className="htw-map-brand-mark">A</span>

          <div>
            <strong>ALDAIR ONE</strong>
            <span>LOCALIZAÇÃO DO PACIENTE</span>
          </div>
        </div>

        <span className="htw-map-live">
          <i />
          GPS ACTIVO
        </span>
      </div>

      <MapContainer
        center={center}
        zoom={16}
        minZoom={3}
        maxZoom={19}
        scrollWheelZoom
        zoomControl={false}
        className="htw-leaflet-map"
        key={`patient-map-${taskId}`}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />

        <ZoomControl position="topright" />

        <RouteMapViewport
          patient={center}
          technician={technicianCenter}
        />

        {/* LINHA ENTRE O TÉCNICO E O PACIENTE */}
        {hasPatientPosition && hasTechnicianPosition && (
          <>
            <Polyline
              positions={routePositions}
              pathOptions={{
                color: "#07845f",
                weight: 6,
                opacity: 0.9,
                lineCap: "round",
                lineJoin: "round"
              }}
            />

            <Polyline
              positions={routePositions}
              pathOptions={{
                color: "#ffffff",
                weight: 2,
                opacity: 0.9,
                dashArray: "7 10"
              }}
            />
          </>
        )}

        {/* MARCADOR DO PACIENTE */}
        <Marker
          position={center}
          icon={patientIcon}
        >
          <Popup>
            <div className="htw-map-popup">
              <strong>Localização do paciente</strong>
              <span>
                Pedido #{String(taskId).slice(-8)}
              </span>
            </div>
          </Popup>
        </Marker>

        {/* MARCADOR DO TÉCNICO */}
        {hasTechnicianPosition && (
          <Marker
            position={technicianCenter}
            icon={technicianIcon}
          >
            <Popup>
              <div className="htw-map-popup">
                <strong>Localização do técnico</strong>
                <span>Posição GPS actualizada</span>
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>

      <div className="htw-map-bottom">
        <div className="htw-map-location-label">
          <Crosshair size={15} />
          <span>Posição GPS recebida</span>
        </div>

        <span className="htw-map-coordinate">
          {patientLat.toFixed(5)}, {patientLon.toFixed(5)}
        </span>

        {hasTechnicianPosition && (
          <div className="htw-map-route-legend">
            <span>
              <i className="patient-dot" />
              Paciente
            </span>

            <span>
              <i className="technician-dot" />
              Técnico
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ==========================================
   GPS DO TÉCNICO — PARTILHA COM O PACIENTE
========================================== */

function TechnicianLocationShare({ taskId, onPosition }) {
  const [sharing, setSharing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [position, setPosition] = useState(null);
  const [gpsError, setGpsError] = useState("");
  const [message, setMessage] = useState("");

  const watchIdRef = useRef(null);
  const lastSentAtRef = useRef(0);
  const startedRef = useRef(false);
  const mountedRef = useRef(true);

  const clearGpsWatch = useCallback(() => {
    if (
      watchIdRef.current !== null &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(
        watchIdRef.current
      );

      watchIdRef.current = null;
    }
  }, []);

  const stopServerSharing = useCallback(async () => {
    if (!startedRef.current) return;

    startedRef.current = false;

    try {
      await healthLaboratoryAPI
        .stopTechnicianLocationSharing(taskId);
    } catch (error) {
      console.error(
        "Erro ao terminar partilha GPS:",
        error
      );
    }
  }, [taskId]);

  const stopSharing = useCallback(async () => {
    clearGpsWatch();

    setSharing(false);
    setStarting(false);
    setPosition(null);

    onPosition?.(null);

    await stopServerSharing();

    if (mountedRef.current) {
      setMessage(
        "Partilha de localização terminada."
      );
    }
  }, [
    clearGpsWatch,
    stopServerSharing,
    onPosition
  ]);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;

      clearGpsWatch();

      if (startedRef.current) {
        startedRef.current = false;

        healthLaboratoryAPI
          .stopTechnicianLocationSharing(taskId)
          .catch(error => {
            console.error(
              "Erro ao encerrar GPS no servidor:",
              error
            );
          });
      }
    };
  }, [taskId, clearGpsWatch]);

  async function startSharing() {
    if (!navigator.geolocation) {
      setGpsError(
        "Este dispositivo não suporta localização GPS."
      );
      return;
    }

    if (starting || sharing) return;

    setStarting(true);
    setGpsError("");
    setMessage("");

    try {
      await healthLaboratoryAPI
        .startTechnicianLocationSharing(taskId);

      startedRef.current = true;
      lastSentAtRef.current = 0;

      watchIdRef.current =
        navigator.geolocation.watchPosition(
          async location => {
            const now = Date.now();

            if (
              now - lastSentAtRef.current < 2500
            ) {
              return;
            }

            lastSentAtRef.current = now;

            const coordinates = {
              latitude: location.coords.latitude,
              longitude: location.coords.longitude,

              accuracy: Number.isFinite(
                location.coords.accuracy
              )
                ? location.coords.accuracy
                : null,

              heading: Number.isFinite(
                location.coords.heading
              )
                ? location.coords.heading
                : null,

              speed: Number.isFinite(
                location.coords.speed
              )
                ? Math.max(0, location.coords.speed)
                : null
            };

            if (mountedRef.current) {
              const capturedPosition = {
                ...coordinates,
                capturedAt: new Date().toISOString()
              };

              setPosition(capturedPosition);
              onPosition?.(capturedPosition);
              setGpsError("");
            }

            try {
              await healthLaboratoryAPI
                .updateTechnicianLocation(
                  taskId,
                  coordinates
                );
            } catch (error) {
              console.error(
                "Erro ao enviar coordenadas GPS:",
                error
              );

              if (mountedRef.current) {
                setGpsError(
                  error.message ||
                  "Não foi possível actualizar a localização."
                );
              }
            }
          },

          async error => {
            clearGpsWatch();

            await stopServerSharing();

            if (!mountedRef.current) return;

            setSharing(false);
            setStarting(false);
            setPosition(null);

            onPosition?.(null);

            const messages = {
              1: "Acesso à localização recusado. Autoriza o GPS nas definições do dispositivo.",
              2: "Não foi possível determinar a tua localização.",
              3: "O tempo para obter a localização terminou."
            };

            setGpsError(
              messages[error.code] ||
              "Ocorreu um erro ao aceder ao GPS."
            );
          },

          {
            enableHighAccuracy: true,
            maximumAge: 2000,
            timeout: 20000
          }
        );

      if (mountedRef.current) {
        setSharing(true);

        setMessage(
          "Partilha GPS activa. A enviar a tua localização ao paciente."
        );
      }
    } catch (error) {
      await stopServerSharing();

      if (mountedRef.current) {
        setGpsError(
          error.message ||
          "Não foi possível iniciar a partilha GPS."
        );
      }
    } finally {
      if (mountedRef.current) {
        setStarting(false);
      }
    }
  }

  return (
    <section className="htw-technician-gps">
      <div className="htw-technician-gps-heading">
        <div className="htw-technician-gps-icon">
          <Navigation size={20} />
        </div>

        <div>
          <strong>A minha localização GPS</strong>

          <span>
            Permite ao paciente acompanhar a tua deslocação.
          </span>
        </div>
      </div>

      <div className="htw-technician-gps-status">
        <span
          className={
            sharing
              ? "htw-gps-status-dot active"
              : "htw-gps-status-dot"
          }
        />

        <strong>
          {sharing
            ? "Partilha GPS activa"
            : "Partilha GPS desligada"}
        </strong>
      </div>

      {position && (
        <div className="htw-technician-gps-coordinates">
          <div>
            <span>Latitude</span>
            <strong>
              {position.latitude.toFixed(6)}
            </strong>
          </div>

          <div>
            <span>Longitude</span>
            <strong>
              {position.longitude.toFixed(6)}
            </strong>
          </div>

          <div>
            <span>Precisão</span>
            <strong>
              {position.accuracy !== null
                ? `± ${Math.round(position.accuracy)} m`
                : "Não indicada"}
            </strong>
          </div>
        </div>
      )}

      {gpsError && (
        <div className="htw-technician-gps-error">
          <AlertCircle size={16} />
          {gpsError}
        </div>
      )}

      {message && !gpsError && (
        <p className="htw-technician-gps-message">
          {message}
        </p>
      )}

      {!sharing ? (
        <button
          type="button"
          className="htw-technician-gps-button start"
          onClick={startSharing}
          disabled={starting}
        >
          {starting ? (
            <>
              <RefreshCw
                size={17}
                className="htw-spin"
              />
              A iniciar GPS...
            </>
          ) : (
            <>
              <LocateFixed size={18} />
              Iniciar partilha GPS
            </>
          )}
        </button>
      ) : (
        <button
          type="button"
          className="htw-technician-gps-button stop"
          onClick={stopSharing}
        >
          <Radio size={18} />
          Terminar partilha GPS
        </button>
      )}

      <p className="htw-technician-gps-disclaimer">
        A tua localização só é partilhada com o paciente
        durante esta recolha. Podes terminar a partilha
        a qualquer momento.
      </p>
    </section>
  );
}

/* ==========================================
   ETA DO TÉCNICO ATÉ AO PACIENTE
   PERCURSO RODOVIÁRIO CALCULADO COM OSRM
========================================== */

function TechnicianRouteETA({
  taskId,
  technicianPosition,
  patientLocation
}) {
  const [routeInfo, setRouteInfo] = useState(null);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [routeError, setRouteError] = useState("");
  const [clock, setClock] = useState(Date.now());

  const routeRequestRef = useRef(0);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setClock(Date.now());
    }, 1000);

    return () => window.clearInterval(interval);
  }, []);

  const technicianLat = Number(
    technicianPosition?.latitude
  );

  const technicianLon = Number(
    technicianPosition?.longitude
  );

  const patientLat = Number(
    patientLocation?.latitude
  );

  const patientLon = Number(
    patientLocation?.longitude
  );

  const hasCoordinates =
    isValidCoordinates(technicianLat, technicianLon) &&
    isValidCoordinates(patientLat, patientLon);

  useEffect(() => {
    if (!hasCoordinates) {
      setRouteInfo(null);
      setLoadingRoute(false);
      setRouteError("");
      return undefined;
    }

    let cancelled = false;

    const calculateRoute = async () => {
      const requestId = ++routeRequestRef.current;

      setLoadingRoute(true);
      setRouteError("");

      try {
        const url =
          "https://router.project-osrm.org/route/v1/driving/" +
          `${technicianLon},${technicianLat};${patientLon},${patientLat}` +
          "?overview=false&steps=false";

        const response = await fetch(url);

        if (!response.ok) {
          throw new Error(
            "Serviço de cálculo de percurso indisponível."
          );
        }

        const data = await response.json();

        if (
          data.code !== "Ok" ||
          !data.routes?.length
        ) {
          throw new Error(
            "Não foi possível calcular o percurso rodoviário."
          );
        }

        if (
          cancelled ||
          requestId !== routeRequestRef.current
        ) {
          return;
        }

        setRouteInfo({
          distance: data.routes[0].distance,
          duration: data.routes[0].duration,
          calculatedAt: Date.now()
        });
      } catch (error) {
        if (!cancelled) {
          setRouteError(
            error.message ||
            "Erro ao calcular o percurso."
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingRoute(false);
        }
      }
    };

    calculateRoute();

    const interval = window.setInterval(
      calculateRoute,
      30000
    );

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [
    taskId,
    hasCoordinates,
    technicianLat,
    technicianLon,
    patientLat,
    patientLon
  ]);

  const secondsLeft = routeInfo
    ? Math.max(
        0,
        routeInfo.duration -
          Math.floor(
            (clock - routeInfo.calculatedAt) / 1000
          )
      )
    : null;

  const etaText = secondsLeft === null
    ? "A calcular"
    : secondsLeft < 60
      ? "Menos de 1 min"
      : `${Math.ceil(secondsLeft / 60)} min`;

  const arrivalTime = secondsLeft !== null
    ? new Date(
        clock + secondsLeft * 1000
      ).toLocaleTimeString("pt-AO", {
        timeZone: "Africa/Luanda",
        hour: "2-digit",
        minute: "2-digit"
      })
    : null;

  const distanceText = routeInfo
    ? routeInfo.distance >= 1000
      ? `${(
          routeInfo.distance / 1000
        ).toLocaleString("pt-AO", {
          maximumFractionDigits: 1
        })} km`
      : `${Math.round(routeInfo.distance)} m`
    : "—";

  return (
    <section
      className="htw-eta-panel"
      aria-live="polite"
    >
      <div className="htw-eta-main">
        <span className="htw-eta-icon">
          <Timer size={23} />
        </span>

        <div className="htw-eta-copy">
          <span className="htw-eta-label">
            Tempo estimado até ao paciente
          </span>

          <strong className="htw-eta-time">
            {etaText}
          </strong>

          <small className="htw-eta-arrival">
            {arrivalTime
              ? `Chegada prevista às ${arrivalTime}`
              : "A aguardar as duas localizações GPS"}
          </small>
        </div>
      </div>

      <div className="htw-eta-divider" />

      <div className="htw-eta-distance">
        <Route size={21} />

        <div>
          <span>Distância restante</span>
          <strong>{distanceText}</strong>
        </div>
      </div>

      {loadingRoute && (
        <span className="htw-eta-note">
          A actualizar o percurso rodoviário…
        </span>
      )}

      {routeError && (
        <span className="htw-eta-error">
          {routeError}
        </span>
      )}

      {!technicianPosition && (
        <span className="htw-eta-note">
          Inicia a partilha GPS para calcular o tempo de chegada.
        </span>
      )}

      {technicianPosition && !patientLocation && (
        <span className="htw-eta-note">
          A aguardar que o paciente partilhe a localização.
        </span>
      )}
    </section>
  );
}

/* ==========================================
   ÁREA DE TRABALHO DO TÉCNICO
========================================== */

function HealthTechnicianWorkspace() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState("");

  const [sampleReferences, setSampleReferences] = useState({});
  const [notes, setNotes] = useState({});
  const [locations, setLocations] = useState({});
  const [technicianPositions, setTechnicianPositions] = useState({});

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  /* ==========================================
     CARREGAR TAREFAS
  ========================================== */

  const loadTasks = useCallback(async (showLoading = false) => {
    if (showLoading) {
      setLoading(true);
    }

    setError("");

    try {
      const response =
        await healthLaboratoryAPI.getTechnicianTasks();

      setTasks(response.requests || []);
    } catch (err) {
      setError(
        err.message ||
        "Não foi possível carregar as tarefas atribuídas."
      );
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadTasks(true);
  }, [loadTasks]);

  useEffect(() => {
    const interval = setInterval(() => {
      loadTasks(false);
    }, 20000);

    return () => clearInterval(interval);
  }, [loadTasks]);

  /* ==========================================
     LOCALIZAÇÃO DO PACIENTE
  ========================================== */

  const activeLocationTaskIds = useMemo(() => {
    return tasks
      .filter(task =>
        task.serviceMode === "home_collection" &&
        ACTIVE_LOCATION_STATUSES.includes(task.status)
      )
      .map(task => String(task.id || task._id))
      .filter(Boolean);
  }, [tasks]);

  const activeLocationKey =
    activeLocationTaskIds.join("|");

  useEffect(() => {
    if (!activeLocationTaskIds.length) {
      return undefined;
    }

    let cancelled = false;

    async function refreshLocations() {
      const results = await Promise.all(
        activeLocationTaskIds.map(async taskId => {
          try {
            const response =
              await healthLaboratoryAPI
                .getPatientLiveLocation(taskId);

            return {
              taskId,
              data: response
            };
          } catch (err) {
            return {
              taskId,
              error:
                err.message ||
                "Localização indisponível."
            };
          }
        })
      );

      if (cancelled) return;

      setLocations(current => {
        const updated = { ...current };

        results.forEach(result => {
          if (result.error) {
            updated[result.taskId] = {
              available: false,
              enabled: false,
              error: result.error
            };

            return;
          }

          /*
           * A API devolve:
           * {
           *   success: true,
           *   enabled: true,
           *   available: true,
           *   location: {
           *     latitude,
           *     longitude,
           *     accuracy,
           *     capturedAt
           *   }
           * }
           *
           * Normalizamos os valores para números,
           * evitando coordenadas recebidas como strings.
           */

          const response = result.data || {};
          const rawLocation = response.location;

          const normalizedLocation =
            rawLocation &&
            isValidCoordinates(
              rawLocation.latitude,
              rawLocation.longitude
            )
              ? {
                  ...rawLocation,
                  latitude: Number(rawLocation.latitude),
                  longitude: Number(rawLocation.longitude)
                }
              : null;

          updated[result.taskId] = {
            ...response,
            location: normalizedLocation,
            available: Boolean(
              response.available && normalizedLocation
            )
          };
        });

        return updated;
      });
    }

    refreshLocations();

    const interval = setInterval(
      refreshLocations,
      7000
    );

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activeLocationKey]);

  /* ==========================================
     ACTUALIZAR ESTADO DA TAREFA
  ========================================== */

  async function updateTask(task, nextStatus) {
    const taskId = task.id || task._id;

    const sampleReference =
      (sampleReferences[taskId] || "").trim();

    if (
      nextStatus === "collected" &&
      !sampleReference
    ) {
      setError(
        "Indica a referência da amostra antes de confirmar a recolha."
      );
      return;
    }

    setUpdatingId(taskId);
    setError("");
    setSuccess("");

    try {
      const response =
        await healthLaboratoryAPI.updateTaskStatus(
          taskId,
          nextStatus,
          {
            note: (notes[taskId] || "").trim(),
            sampleReference
          }
        );

      setSuccess(
        response.message ||
        "Estado da tarefa atualizado."
      );

      setSampleReferences(current => ({
        ...current,
        [taskId]: ""
      }));

      setNotes(current => ({
        ...current,
        [taskId]: ""
      }));

      if (
        nextStatus === "collected" ||
        nextStatus === "processing"
      ) {
        setTechnicianPositions(current => {
          const updated = { ...current };
          delete updated[taskId];
          return updated;
        });
      }

      await loadTasks(false);
    } catch (err) {
      setError(
        err.message ||
        "Não foi possível atualizar a tarefa."
      );
    } finally {
      setUpdatingId("");
    }
  }

  /* ==========================================
     APRESENTAR LOCALIZAÇÃO DO PACIENTE
  ========================================== */

  function renderLocation(taskId) {
    const locationData = locations[taskId];

    if (!locationData) {
      return (
        <div className="htw-location-waiting">
          <Radio size={18} />

          <div>
            <strong>A verificar localização</strong>

            <span>
              Aguardando resposta do dispositivo do paciente.
            </span>
          </div>
        </div>
      );
    }

    if (locationData.error) {
      return (
        <div className="htw-location-waiting">
          <AlertCircle size={18} />

          <div>
            <strong>
              Localização temporariamente indisponível
            </strong>

            <span>
              Não foi possível consultar a localização deste pedido.
            </span>
          </div>
        </div>
      );
    }

    if (
      !locationData.available ||
      !locationData.location
    ) {
      return (
        <div className="htw-location-waiting">
          <LocateFixed size={19} />

          <div>
            <strong>
              {locationData.enabled
                ? "A aguardar sinal GPS"
                : "Partilha GPS ainda não iniciada"}
            </strong>

            <span>
              O paciente precisa de autorizar e iniciar
              a partilha da localização no seu dispositivo.
            </span>
          </div>
        </div>
      );
    }

    const location = locationData.location;

    const latitude = Number(location.latitude);
    const longitude = Number(location.longitude);

    if (!isValidCoordinates(latitude, longitude)) {
      return (
        <div className="htw-location-waiting">
          <AlertCircle size={18} />

          <div>
            <strong>Coordenadas inválidas</strong>

            <span>
              Ainda não foi possível apresentar o mapa.
            </span>
          </div>
        </div>
      );
    }

    const mapUrls = getMapUrls(
      latitude,
      longitude
    );

    return (
      <div className="htw-location-content">
        <div className="htw-location-meta">
          <div>
            <span className="htw-live-dot" />
            <strong>Localização recebida</strong>
          </div>

          <span>
            <Clock size={14} />
            {formatDateTime(location.capturedAt)}
          </span>
        </div>

        <PatientLocationMap
          latitude={latitude}
          longitude={longitude}
          taskId={taskId}
          technicianPosition={technicianPositions[taskId]}
        />

        <div className="htw-coordinates">
          <div>
            <span>Latitude</span>
            <strong>
              {latitude.toFixed(6)}
            </strong>
          </div>

          <div>
            <span>Longitude</span>
            <strong>
              {longitude.toFixed(6)}
            </strong>
          </div>

          <div>
            <span>Precisão GPS</span>

            <strong>
              {Number.isFinite(Number(location.accuracy))
                ? `± ${Math.round(Number(location.accuracy))} m`
                : "Não indicada"}
            </strong>
          </div>
        </div>

        <a
          className="htw-navigation-link"
          href={mapUrls.directions}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Navigation size={17} />

          Abrir navegação no Google Maps

          <ExternalLink size={15} />
        </a>

        <p className="htw-location-disclaimer">
          A posição apresentada corresponde à última
          localização enviada pelo paciente. Confirma
          sempre o horário da actualização antes de iniciar
          ou continuar a deslocação.
        </p>
      </div>
    );
  }

  /* ==========================================
     RENDERIZAR CARTÃO DA TAREFA
  ========================================== */

  function renderTask(task) {
    const taskId = String(task.id || task._id);

    const nextAction = NEXT_STATUS[task.status];

    const patient = task.patient || {};

    const isUpdating = updatingId === taskId;

    const isHomeCollection =
      task.serviceMode === "home_collection";

    const isLocationActive =
      isHomeCollection &&
      ACTIVE_LOCATION_STATUSES.includes(task.status);

    return (
      <article
        className="htw-task-card"
        key={taskId}
      >
        <header className="htw-task-header">
          <div className="htw-task-icon">
            <FlaskConical size={22} />
          </div>

          <div className="htw-task-title">
            <strong>Pedido laboratorial</strong>

            <span>
              {STATUS_LABELS[task.status] || task.status}
            </span>
          </div>

          <span className={`htw-status ${task.status}`}>
            {STATUS_LABELS[task.status] || task.status}
          </span>
        </header>

        <div className="htw-task-details">
          <div>
            <span>Paciente</span>
            <strong>
              {patient.name || "Paciente"}
            </strong>
          </div>

          <div>
            <span>Data confirmada</span>
            <strong>
              {formatDate(task.confirmedDate)}
            </strong>
          </div>

          <div>
            <span>Período</span>
            <strong>
              {task.confirmedPeriod || "Não definido"}
            </strong>
          </div>

          <div>
            <span>Modalidade</span>
            <strong>
              {isHomeCollection
                ? "Recolha ao domicílio"
                : "Visita ao laboratório"}
            </strong>
          </div>
        </div>

        {isHomeCollection && (
          <div className="htw-contact">
            <div>
              <MapPin size={17} />
              <span>
                {formatAddress(task.address)}
              </span>
            </div>

            <div>
              <Phone size={17} />
              <span>
                {task.contactPhone || "Telefone não indicado"}
              </span>
            </div>
          </div>
        )}

        {/* GPS DO TÉCNICO */}
        {isHomeCollection && isLocationActive && (
          <TechnicianLocationShare
            taskId={taskId}
            onPosition={position =>
              setTechnicianPositions(current => {
                if (!position) {
                  const updated = { ...current };
                  delete updated[taskId];
                  return updated;
                }

                return {
                  ...current,
                  [taskId]: position
                };
              })
            }
          />
        )}

        {/* GPS DO PACIENTE */}
        {isHomeCollection && isLocationActive && (
          <section className="htw-location-panel">
            <header className="htw-location-heading">
              <div className="htw-location-heading-icon">
                <LocateFixed size={20} />
              </div>

              <div>
                <strong>Localização do paciente</strong>

                <span>
                  Acompanhamento GPS da recolha ao domicílio
                </span>
              </div>
            </header>

            <TechnicianRouteETA
              taskId={taskId}
              technicianPosition={technicianPositions[taskId]}
              patientLocation={locations[taskId]?.location}
            />

            {renderLocation(taskId)}
          </section>
        )}

        {isHomeCollection &&
          ["collected", "processing"].includes(task.status) && (
            <div className="htw-location-finished">
              <CheckCircle2 size={17} />

              A recolha foi concluída. O acompanhamento GPS
              desta tarefa foi encerrado.
            </div>
          )}

        <section className="htw-exams">
          <h4>Exames solicitados</h4>

          {Array.isArray(task.exams) &&
            task.exams.map((exam, index) => (
              <div
                className="htw-exam"
                key={exam.exam || exam._id || index}
              >
                <ClipboardList size={16} />

                <span>
                  {exam.name ||
                    exam.examName ||
                    "Exame laboratorial"}
                </span>
              </div>
            ))}
        </section>

        {task.patientNote && (
          <div className="htw-patient-note">
            <strong>Observação do paciente</strong>
            <p>{task.patientNote}</p>
          </div>
        )}

        {task.sampleReference && (
          <div className="htw-sample-reference">
            <PackageCheck size={17} />

            Referência da amostra: {task.sampleReference}
          </div>
        )}

        {nextAction && (
          <div className="htw-task-actions">
            {task.status === "on_the_way" && (
              <label>
                Referência da amostra

                <input
                  value={sampleReferences[taskId] || ""}
                  onChange={event =>
                    setSampleReferences(current => ({
                      ...current,
                      [taskId]: event.target.value
                    }))
                  }
                  placeholder="Introduz a referência da amostra"
                  maxLength={100}
                />
              </label>
            )}

            <label>
              Observação da tarefa (opcional)

              <textarea
                rows={2}
                maxLength={500}
                value={notes[taskId] || ""}
                onChange={event =>
                  setNotes(current => ({
                    ...current,
                    [taskId]: event.target.value
                  }))
                }
                placeholder="Adiciona uma observação..."
              />
            </label>

            <button
              type="button"
              disabled={
                isUpdating ||
                (
                  task.status === "on_the_way" &&
                  !sampleReferences[taskId]?.trim()
                )
              }
              onClick={() =>
                updateTask(task, nextAction.value)
              }
            >
              {isUpdating ? (
                <>
                  <RefreshCw
                    className="htw-spin"
                    size={17}
                  />

                  A actualizar...
                </>
              ) : (
                <>
                  {task.status === "technician_assigned"
                    ? <Truck size={17} />
                    : <CheckCircle2 size={17} />}

                  {nextAction.label}
                </>
              )}
            </button>
          </div>
        )}

        {task.status === "processing" && (
          <div className="htw-processing">
            <CheckCircle2 size={18} />

            Amostra entregue para processamento laboratorial.
          </div>
        )}
      </article>
    );
  }

  /* ==========================================
     INTERFACE PRINCIPAL
  ========================================== */

  return (
    <div className="htw-container">
      <header className="htw-heading">
        <div className="htw-heading-icon">
          <FlaskConical size={25} />
        </div>

        <div>
          <span>ALDAIR ONE · TELE SAÚDE</span>

          <h2>As minhas tarefas laboratoriais</h2>

          <p>
            Consulta os pedidos atribuídos, acompanha as
            recolhas e actualiza o progresso das tarefas.
          </p>
        </div>
      </header>

      {error && (
        <div className="htw-alert error">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {success && (
        <div className="htw-alert success">
          <CheckCircle2 size={18} />
          {success}
        </div>
      )}

      <div className="htw-toolbar">
        <div>
          <strong>{tasks.length}</strong>
          <span> tarefa(s) atribuída(s)</span>
        </div>

        <button
          type="button"
          onClick={() => loadTasks(true)}
          disabled={loading}
        >
          <RefreshCw
            size={17}
            className={loading ? "htw-spin" : ""}
          />

          Actualizar
        </button>
      </div>

      {loading ? (
        <div className="htw-empty">
          <RefreshCw
            className="htw-spin"
            size={28}
          />

          <strong>A carregar tarefas...</strong>
        </div>
      ) : tasks.length === 0 ? (
        <div className="htw-empty">
          <CalendarDays size={34} />

          <strong>
            Não tens tarefas atribuídas
          </strong>

          <p>
            Quando a administração te atribuir um pedido
            laboratorial, ele aparecerá nesta área.
          </p>
        </div>
      ) : (
        <div className="htw-task-list">
          {tasks.map(renderTask)}
        </div>
      )}
    </div>
  );
}

export default HealthTechnicianWorkspace;
