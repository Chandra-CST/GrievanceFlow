import { useEffect, useState } from "react";
import classifyGrievance from "./utils/classifier";
import { uploadGrievanceMedia } from "./Services/grievanceService";

const API_URL = "http://localhost:8080/api/grievances";

const ADMIN_PASSCODE = "admin123";

const SEED_GRIEVANCES = [
  {
    id: 1,
    name: "Rohan Sharma",
    location: "Sector 14, Main Market",
    category: "Electricity",
    department: "Electricity Department",
    priority: "High",
    status: "Pending",
    description: "Severe electric transformer spark and loose live wires creating immediate danger of accident.",
    deadline: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    createdAt: new Date().toISOString(),
    actionRequired: true,
    overdue: false,
    media: []
  },
  {
    id: 2,
    name: "Richa Gupta",
    location: "Civil Lines, Near Metro",
    category: "Water Supply",
    department: "Water Department",
    priority: "Medium",
    status: "In Progress",
    description: "Main underground water pipeline burst causing road flooding and dirty water supply.",
    deadline: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 77 * 3600 * 1000).toISOString(),
    actionRequired: true,
    overdue: true,
    media: []
  },
  {
    id: 3,
    name: "Shubham Mishra",
    location: "Rohini Sector 7",
    category: "Sanitation",
    department: "Municipal Services",
    priority: "Medium",
    status: "Resolved",
    description: "Large amount of garbage accumulating near the community park creating foul smell.",
    deadline: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
    actionRequired: false,
    overdue: false,
    media: []
  }
];

function App() {
  const [role, setRole] = useState("citizen");
  const [adminUnlocked, setAdminUnlocked] = useState(false);

  const [grievance, setGrievance] = useState({
    name: "",
    description: "",
    location: "",
  });

  const [selectedFiles, setSelectedFiles] = useState([]);

  const [grievances, setGrievances] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");

  const [trackingId, setTrackingId] = useState("");
  const [trackedGrievance, setTrackedGrievance] = useState(null);
  const [trackingMessage, setTrackingMessage] = useState("");

  useEffect(() => {
    fetchGrievances();
  }, []);

  async function fetchGrievances() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(API_URL);

      if (!response.ok) {
        throw new Error("Failed to load grievances.");
      }

      const data = await response.json();

      setGrievances(data);

      if (trackingId) {
        const tracked = data.find(
          (item) => String(item.id) === String(trackingId)
        );

        if (tracked) {
          setTrackedGrievance(tracked);
        }
      }
    } catch (error) {
      console.warn("Backend unavailable, loading local fallback data:", error);

      const localData = localStorage.getItem("cityset_local_grievances");
      const fallbackList = localData ? JSON.parse(localData) : SEED_GRIEVANCES;

      setGrievances(fallbackList);

      if (trackingId) {
        const tracked = fallbackList.find(
          (item) => String(item.id) === String(trackingId)
        );

        if (tracked) {
          setTrackedGrievance(tracked);
        }
      }
    } finally {
      setLoading(false);
    }
  }

  function handleChange(event) {
    setGrievance({
      ...grievance,
      [event.target.name]: event.target.value,
    });

    setError("");
  }

  function handleFilesChange(event) {
    const files = Array.from(event.target.files || []);

    if (files.length > 3) {
      setError("You can upload a maximum of 3 files.");
      setSelectedFiles([]);
      event.target.value = "";
      return;
    }

    for (const file of files) {
      const isImage = file.type.startsWith("image/");
      const isMp4 = file.type === "video/mp4";

      if (!isImage && !isMp4) {
        setError(
          `"${file.name}" is not supported. Please select images or MP4 videos.`
        );

        setSelectedFiles([]);
        event.target.value = "";
        return;
      }

      if (file.size > 20 * 1024 * 1024) {
        setError(
          `"${file.name}" is too large. Each file must be smaller than 20 MB.`
        );

        setSelectedFiles([]);
        event.target.value = "";
        return;
      }
    }

    setSelectedFiles(files);
    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const name = grievance.name.trim();
    const description = grievance.description.trim();
    const location = grievance.location.trim();

    if (name.length < 2) {
      setError("Name must contain at least 2 characters.");
      return;
    }

    if (location.length < 2) {
      setError("Please enter a valid location.");
      return;
    }

    if (description.length < 10) {
      setError(
        "Please describe the grievance in at least 10 characters."
      );
      return;
    }

    const duplicate = grievances.some(
      (item) =>
        item.name?.toLowerCase() === name.toLowerCase() &&
        item.location?.toLowerCase() === location.toLowerCase() &&
        item.description?.toLowerCase() === description.toLowerCase()
    );

    if (duplicate) {
      setError("A similar grievance has already been submitted.");
      return;
    }

    try {
      const classification = classifyGrievance(description);

      const newGrievance = {
        name,
        description,
        location,
        category: classification.category,
        department: classification.department,
        priority: classification.priority,
        status: "Pending",
      };

      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(newGrievance),
      });

      if (!response.ok) {
        throw new Error("Failed to submit grievance.");
      }

      const savedGrievance = await response.json();

      if (selectedFiles.length > 0) {
        try {
          await uploadGrievanceMedia(
            savedGrievance.id,
            selectedFiles
          );
        } catch (mediaError) {
          console.error(mediaError);

          setError(
            "Grievance was submitted, but the media upload failed. You can still track the grievance."
          );

          setGrievances((previous) => [
            ...previous,
            savedGrievance,
          ]);

          resetGrievanceForm();

          setTrackedGrievance(savedGrievance);
          setTrackingId(String(savedGrievance.id));
          setTrackingMessage("");

          return;
        }
      }

      setGrievances((previous) => [
        ...previous,
        savedGrievance,
      ]);

      resetGrievanceForm();

      setError("");

      setTrackedGrievance(savedGrievance);
      setTrackingId(String(savedGrievance.id));
      setTrackingMessage("");

      alert(
        `Grievance submitted successfully!\nYour Grievance ID is ${savedGrievance.id}`
      );
    } catch (error) {
      console.warn("Backend offline, saving locally:", error);

      const fallbackId = (Date.now() % 9000) + 1000;
      const hours = newGrievance.priority === "High" ? 24 : 72;
      const localGrievance = {
        ...newGrievance,
        id: fallbackId,
        createdAt: new Date().toISOString(),
        deadline: new Date(Date.now() + hours * 3600 * 1000).toISOString(),
        actionRequired: true,
        overdue: false,
        media: [],
      };

      const updated = [localGrievance, ...grievances];
      setGrievances(updated);
      localStorage.setItem(
        "cityset_local_grievances",
        JSON.stringify(updated)
      );

      resetGrievanceForm();
      setError("");

      setTrackedGrievance(localGrievance);
      setTrackingId(String(localGrievance.id));
      setTrackingMessage("");

      alert(
        `Grievance submitted successfully!\nYour Grievance ID is ${localGrievance.id}`
      );
    }
  }

  function resetGrievanceForm() {
    setGrievance({
      name: "",
      description: "",
      location: "",
    });

    setSelectedFiles([]);
  }

  async function updateStatus(id, newStatus) {
    try {
      const response = await fetch(
        `${API_URL}/${id}/status?status=${encodeURIComponent(
          newStatus
        )}`,
        {
          method: "PUT",
        }
      );

      if (!response.ok) {
        throw new Error("Failed to update status.");
      }

      const updatedGrievance = await response.json();

      setGrievances((previous) =>
        previous.map((item) =>
          item.id === updatedGrievance.id
            ? updatedGrievance
            : item
        )
      );

      if (trackedGrievance?.id === id) {
        setTrackedGrievance(updatedGrievance);
      }
    } catch (error) {
      console.warn("Backend offline, updating status locally:", error);

      const updated = grievances.map((item) =>
        item.id === id
          ? {
              ...item,
              status: newStatus,
              actionRequired: newStatus === "Pending",
              overdue:
                newStatus === "Resolved" ? false : item.overdue,
            }
          : item
      );

      setGrievances(updated);
      localStorage.setItem(
        "cityset_local_grievances",
        JSON.stringify(updated)
      );

      if (trackedGrievance?.id === id) {
        setTrackedGrievance({
          ...trackedGrievance,
          status: newStatus,
          actionRequired: newStatus === "Pending",
          overdue:
            newStatus === "Resolved"
              ? false
              : trackedGrievance.overdue,
        });
      }
    }
  }

  async function deleteGrievance(id) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this grievance?"
    );

    if (!confirmed) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Failed to delete grievance.");
      }

      setGrievances((previous) =>
        previous.filter((item) => item.id !== id)
      );

      if (trackedGrievance?.id === id) {
        setTrackedGrievance(null);
        setTrackingId("");
      }
    } catch (error) {
      console.warn("Backend offline, deleting locally:", error);

      const updated = grievances.filter((item) => item.id !== id);
      setGrievances(updated);
      localStorage.setItem(
        "cityset_local_grievances",
        JSON.stringify(updated)
      );

      if (trackedGrievance?.id === id) {
        setTrackedGrievance(null);
        setTrackingId("");
      }
    }
  }

  function trackGrievance(event) {
    event.preventDefault();

    const id = trackingId.trim();

    const result = grievances.find(
      (item) => String(item.id) === id
    );

    if (result) {
      setTrackedGrievance(result);
      setTrackingMessage("");
    } else {
      setTrackedGrievance(null);
      setTrackingMessage("No grievance found with this ID.");
    }
  }

  function formatDate(date) {
    if (!date) {
      return "Not available";
    }

    return new Date(date).toLocaleString();
  }

  function formatDeadline(date) {
    if (!date) {
      return "Not available";
    }

    return new Date(date).toLocaleString();
  }

  function getTimeRemaining(deadline) {
    if (!deadline) {
      return "Not available";
    }

    const deadlineTime = new Date(deadline).getTime();
    const now = Date.now();

    const difference = deadlineTime - now;

    if (difference <= 0) {
      return "Overdue";
    }

    const totalMinutes = Math.floor(
      difference / (1000 * 60)
    );

    const days = Math.floor(totalMinutes / (60 * 24));

    const hours = Math.floor(
      (totalMinutes % (60 * 24)) / 60
    );

    const minutes = totalMinutes % 60;

    if (days > 0) {
      return `${days}d ${hours}h remaining`;
    }

    if (hours > 0) {
      return `${hours}h ${minutes}m remaining`;
    }

    return `${minutes}m remaining`;
  }

  function isOverdue(item) {
    if (!item || item.status === "Resolved") {
      return false;
    }

    if (typeof item.overdue === "boolean") {
      return item.overdue;
    }

    if (!item.deadline) {
      return false;
    }

    return new Date(item.deadline).getTime() < Date.now();
  }

  function requiresAction(item) {
    if (!item || item.status === "Resolved") {
      return false;
    }

    if (typeof item.actionRequired === "boolean") {
      return item.actionRequired;
    }

    return item.status === "Pending";
  }

  function getStatusClass(status) {
    if (status === "Resolved") {
      return "badge resolved";
    }

    if (status === "In Progress") {
      return "badge progress";
    }

    return "badge pending";
  }

  function getPriorityClass(priority) {
    if (priority === "High") {
      return "badge high";
    }

    return "badge medium";
  }

  function handleAdminClick() {
    if (adminUnlocked) {
      setRole("admin");
      return;
    }

    const enteredCode = window.prompt(
      "Enter admin passcode:"
    );

    if (enteredCode === null) {
      return;
    }

    if (enteredCode === ADMIN_PASSCODE) {
      setAdminUnlocked(true);
      setRole("admin");
    } else {
      alert("Incorrect passcode.");
    }
  }

  function exportToCSV() {
    const headers = [
      "ID",
      "Name",
      "Location",
      "Category",
      "Department",
      "Priority",
      "Status",
      "Deadline",
    ];

    const rows = grievances.map((item) => [
      item.id,
      item.name,
      item.location,
      item.category,
      item.department,
      item.priority,
      item.status,
      item.status === "Resolved"
        ? ""
        : formatDeadline(item.deadline),
    ]);

    const csvContent = [headers, ...rows]
      .map((row) =>
        row
          .map(
            (cell) =>
              `"${String(cell).replace(/"/g, '""')}"`
          )
          .join(",")
      )
      .join("\n");

    const blob = new Blob([csvContent], {
      type: "text/csv",
    });

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = `cityset-grievances-${Date.now()}.csv`;

    link.click();

    URL.revokeObjectURL(url);
  }

  const total = grievances.length;

  const pending = grievances.filter(
    (item) => item.status === "Pending"
  ).length;

  const inProgress = grievances.filter(
    (item) => item.status === "In Progress"
  ).length;

  const resolved = grievances.filter(
    (item) => item.status === "Resolved"
  ).length;

  const highPriority = grievances.filter(
    (item) => item.priority === "High"
  ).length;

  const filteredGrievances = grievances.filter((item) => {
    const searchText = search.toLowerCase();

    const matchesSearch =
      item.description
        ?.toLowerCase()
        .includes(searchText) ||
      item.name
        ?.toLowerCase()
        .includes(searchText) ||
      item.location
        ?.toLowerCase()
        .includes(searchText);

    const matchesStatus =
      statusFilter === "All" ||
      item.status === statusFilter;

    const matchesPriority =
      priorityFilter === "All" ||
      item.priority === priorityFilter;

    const matchesCategory =
      categoryFilter === "All" ||
      item.category === categoryFilter;

    return (
      matchesSearch &&
      matchesStatus &&
      matchesPriority &&
      matchesCategory
    );
  });

  const categoryCounts = grievances.reduce(
    (counts, item) => {
      counts[item.category] =
        (counts[item.category] || 0) + 1;

      return counts;
    },
    {}
  );

  const locationCounts = grievances.reduce(
    (counts, item) => {
      const location = item.location?.trim();

      if (location) {
        counts[location] =
          (counts[location] || 0) + 1;
      }

      return counts;
    },
    {}
  );

  const locationInsights = Object.entries(
    locationCounts
  ).sort((a, b) => b[1] - a[1]);

  const statusBreakdown = [
    {
      label: "Pending",
      count: pending,
      className: "pending",
    },
    {
      label: "In Progress",
      count: inProgress,
      className: "progress",
    },
    {
      label: "Resolved",
      count: resolved,
      className: "resolved",
    },
  ];

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-card">
          <div className="loading-icon">🏙️</div>

          <h2>Loading CitySet</h2>

          <p>
            Connecting to the civic services...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">🏙️</div>

          <div>
            <h1>CitySet</h1>
            <p>Citizen Grievance Management</p>
          </div>
        </div>

        <nav className="nav-actions">
          <button
            className={
              role === "citizen"
                ? "nav-button active"
                : "nav-button"
            }
            onClick={() => setRole("citizen")}
          >
            👤 Citizen
          </button>

          <button
            className={
              role === "admin"
                ? "nav-button active"
                : "nav-button"
            }
            onClick={handleAdminClick}
          >
            🛡️ Admin
          </button>
        </nav>
      </header>

      <main className="dashboard">
        {role === "citizen" && (
          <>
            <section className="hero-card">
              <div className="hero-content">
                <span className="eyebrow">
                  SMART CIVIC PLATFORM
                </span>

                <h2>Make your city better.</h2>

                <p>
                  Report civic issues, track their progress,
                  and help local authorities build cleaner,
                  safer and better-connected communities.
                </p>

                <div className="hero-stats">
                  <div>
                    <strong>{total}</strong>
                    <span>Total Reports</span>
                  </div>

                  <div>
                    <strong>{resolved}</strong>
                    <span>Resolved</span>
                  </div>

                  <div>
                    <strong>{pending}</strong>
                    <span>Pending</span>
                  </div>
                </div>
              </div>

              <div className="hero-visual">
                <div className="city-circle">🏙️</div>
              </div>
            </section>

            <div className="citizen-grid">
              <section className="card">
                <div className="section-heading">
                  <div className="section-icon">📝</div>

                  <div>
                    <h2>Submit a Grievance</h2>

                    <p>
                      Tell us what needs attention in your
                      area.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSubmit}>
                  <div className="form-group">
                    <label>Your Name</label>

                    <input
                      name="name"
                      placeholder="Enter your full name"
                      value={grievance.name}
                      onChange={handleChange}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Location</label>

                    <input
                      name="location"
                      placeholder="City, area or landmark"
                      value={grievance.location}
                      onChange={handleChange}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Describe the Issue</label>

                    <textarea
                      name="description"
                      placeholder="Describe the problem in detail..."
                      value={grievance.description}
                      onChange={handleChange}
                      required
                    />

                    <label
                      htmlFor="grievance-media"
                      className="media-upload"
                    >
                      <span>
                        📎 Attach photos or videos
                      </span>

                      <input
                        id="grievance-media"
                        type="file"
                        accept="image/*,video/mp4"
                        multiple
                        onChange={handleFilesChange}
                      />

                      <small>
                        Maximum 3 files • Images and MP4
                        videos • 20 MB per file
                      </small>
                    </label>

                    {selectedFiles.length > 0 && (
                      <div className="selected-files">
                        <strong>
                          Selected files:
                        </strong>

                        {selectedFiles.map(
                          (file, index) => (
                            <div
                              className="selected-file"
                              key={`${file.name}-${index}`}
                            >
                              <span>
                                {file.type.startsWith(
                                  "video/"
                                )
                                  ? "🎥"
                                  : "🖼️"}{" "}
                                {file.name}
                              </span>

                              <small>
                                {(
                                  file.size /
                                  (1024 * 1024)
                                ).toFixed(2)}{" "}
                                MB
                              </small>
                            </div>
                          )
                        )}
                      </div>
                    )}
                  </div>

                  {error && (
                    <div className="error-message">
                      ⚠️ {error}
                    </div>
                  )}

                  <button
                    className="primary-button"
                    type="submit"
                  >
                    Submit Grievance →
                  </button>
                </form>
              </section>

              <section className="card tracking-card">
                <div className="section-heading">
                  <div className="section-icon">🔎</div>

                  <div>
                    <h2>Track Your Grievance</h2>

                    <p>
                      Check the current status of your
                      report.
                    </p>
                  </div>
                </div>

                <form onSubmit={trackGrievance}>
                  <div className="form-group">
                    <label>Grievance ID</label>

                    <input
                      type="text"
                      placeholder="e.g. 1"
                      value={trackingId}
                      onChange={(event) =>
                        setTrackingId(
                          event.target.value
                        )
                      }
                      required
                    />
                  </div>

                  <button
                    className="secondary-button"
                    type="submit"
                  >
                    Track Status
                  </button>
                </form>

                {trackingMessage && (
                  <div className="error-message">
                    {trackingMessage}
                  </div>
                )}

                {trackedGrievance && (
                  <div className="tracking-result">
                    <div className="tracking-header">
                      <div>
                        <span>Grievance</span>

                        <strong>
                          #{trackedGrievance.id}
                        </strong>
                      </div>

                      <span
                        className={getStatusClass(
                          trackedGrievance.status
                        )}
                      >
                        {trackedGrievance.status}
                      </span>
                    </div>

                    <h3>
                      {trackedGrievance.description}
                    </h3>

                    <div className="detail-grid">
                      <div>
                        <span>Category</span>

                        <strong>
                          {trackedGrievance.category}
                        </strong>
                      </div>

                      <div>
                        <span>Department</span>

                        <strong>
                          {trackedGrievance.department}
                        </strong>
                      </div>

                      <div>
                        <span>Priority</span>

                        <strong>
                          <span
                            className={getPriorityClass(
                              trackedGrievance.priority
                            )}
                          >
                            {trackedGrievance.priority}
                          </span>
                        </strong>
                      </div>

                      <div>
                        <span>Location</span>

                        <strong>
                          {trackedGrievance.location}
                        </strong>
                      </div>

                      {trackedGrievance.status !==
                      "Resolved" ? (
                        <>
                          <div>
                            <span>Deadline</span>

                            <strong>
                              {formatDeadline(
                                trackedGrievance.deadline
                              )}
                            </strong>
                          </div>

                          <div>
                            <span>
                              Time Remaining
                            </span>

                            <strong>
                              {getTimeRemaining(
                                trackedGrievance.deadline
                              )}
                            </strong>
                          </div>
                        </>
                      ) : (
                        <div>
                          <span>Resolution</span>

                          <strong>
                            Completed Successfully ✅
                          </strong>
                        </div>
                      )}
                    </div>

                    {isOverdue(
                      trackedGrievance
                    ) &&
                      trackedGrievance.status !==
                        "Resolved" && (
                        <div className="error-message">
                          🔴 This grievance is overdue.
                          Authority action is required.
                        </div>
                      )}

                    {requiresAction(
                      trackedGrievance
                    ) &&
                      trackedGrievance.status !==
                        "Resolved" && (
                        <div className="error-message">
                          ⚠️ This grievance is currently
                          awaiting authority action.
                        </div>
                      )}

                    {trackedGrievance.media &&
                      trackedGrievance.media.length > 0 && (
                        <div className="attached-media-section">
                          <span className="media-title">
                            Attached Evidence ({trackedGrievance.media.length})
                          </span>
                          <div className="grievance-media-gallery">
                            {trackedGrievance.media.map((file) => (
                              <a
                                key={file.id}
                                href={`http://localhost:8080${file.filePath}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="grievance-media-item"
                                title={`Click to view ${file.fileName}`}
                              >
                                {file.fileType?.startsWith("video/") ? (
                                  <div className="video-thumb">🎥 {file.fileName}</div>
                                ) : (
                                  <img
                                    src={`http://localhost:8080${file.filePath}`}
                                    alt={file.fileName}
                                    className="grievance-media-thumb"
                                  />
                                )}
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                    <p className="submitted-date">
                      Submitted:{" "}
                      {formatDate(
                        trackedGrievance.createdAt
                      )}
                    </p>
                  </div>
                )}

                {!trackedGrievance &&
                  !trackingMessage && (
                    <div className="empty-state">
                      <span>📍</span>

                      <p>
                        Enter your grievance ID to see
                        its status.
                      </p>
                    </div>
                  )}
              </section>
            </div>
          </>
        )}

        {role === "admin" && (
          <>
            <section className="admin-header-card">
              <div>
                <span className="eyebrow">
                  ADMINISTRATION
                </span>

                <h2>CitySet Control Center</h2>

                <p>
                  Monitor, analyze and manage citizen
                  grievances from one place.
                </p>
              </div>

              <button
                className="export-button"
                type="button"
                onClick={exportToCSV}
                disabled={total === 0}
              >
                ↓ Export CSV
              </button>
            </section>

            <section className="metric-grid">
              <div className="metric-card">
                <span className="metric-icon blue">
                  📊
                </span>

                <div>
                  <span>Total Grievances</span>
                  <strong>{total}</strong>
                </div>
              </div>

              <div className="metric-card">
                <span className="metric-icon yellow">
                  ⏳
                </span>

                <div>
                  <span>Pending</span>
                  <strong>{pending}</strong>
                </div>
              </div>

              <div className="metric-card">
                <span className="metric-icon purple">
                  ⚙️
                </span>

                <div>
                  <span>In Progress</span>
                  <strong>{inProgress}</strong>
                </div>
              </div>

              <div className="metric-card">
                <span className="metric-icon green">
                  ✓
                </span>

                <div>
                  <span>Resolved</span>
                  <strong>{resolved}</strong>
                </div>
              </div>

              <div className="metric-card">
                <span className="metric-icon red">
                  !
                </span>

                <div>
                  <span>High Priority</span>
                  <strong>{highPriority}</strong>
                </div>
              </div>
            </section>

            <div className="analytics-grid">
              <section className="card">
                <div className="section-heading">
                  <div className="section-icon">📈</div>

                  <div>
                    <h2>Status Overview</h2>

                    <p>
                      Current grievance resolution
                      progress.
                    </p>
                  </div>
                </div>

                {total === 0 ? (
                  <div className="empty-state">
                    <span>📭</span>

                    <p>
                      No grievances submitted yet.
                    </p>
                  </div>
                ) : (
                  <div className="analytics-list">
                    {statusBreakdown.map((item) => (
                      <div
                        className="stat-row"
                        key={item.label}
                      >
                        <span className="stat-label">
                          {item.label}
                        </span>

                        <span className="stat-track">
                          <span
                            className={`stat-fill ${item.className}`}
                            style={{
                              width: `${
                                (item.count / total) *
                                100
                              }%`,
                            }}
                          />
                        </span>

                        <span className="stat-count">
                          {item.count}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="card">
                <div className="section-heading">
                  <div className="section-icon">🗂️</div>

                  <div>
                    <h2>Category Analytics</h2>

                    <p>
                      Issues grouped by civic
                      department.
                    </p>
                  </div>
                </div>

                {Object.keys(categoryCounts).length ===
                0 ? (
                  <div className="empty-state">
                    <span>📂</span>

                    <p>
                      No category data available.
                    </p>
                  </div>
                ) : (
                  <div className="analytics-list">
                    {Object.entries(
                      categoryCounts
                    ).map(([category, count]) => (
                      <div
                        className="stat-row"
                        key={category}
                      >
                        <span className="stat-label">
                          {category}
                        </span>

                        <span className="stat-track">
                          <span
                            className="stat-fill category"
                            style={{
                              width: `${
                                (count / total) *
                                100
                              }%`,
                            }}
                          />
                        </span>

                        <span className="stat-count">
                          {count}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <section className="card">
              <div className="section-heading">
                <div className="section-icon">📍</div>

                <div>
                  <h2>Location Insights</h2>

                  <p>
                    Areas generating the highest
                    number of reports.
                  </p>
                </div>
              </div>

              {locationInsights.length === 0 ? (
                <div className="empty-state">
                  <span>📍</span>

                  <p>
                    No location data available.
                  </p>
                </div>
              ) : (
                <div className="location-grid">
                  {locationInsights.map(
                    ([location, count], index) => (
                      <div
                        className="location-card"
                        key={location}
                      >
                        <div className="location-rank">
                          #{index + 1}
                        </div>

                        <div>
                          <strong>
                            {location}
                          </strong>

                          <span>
                            {count} grievance
                            {count !== 1 ? "s" : ""}
                          </span>
                        </div>
                      </div>
                    )
                  )}
                </div>
              )}
            </section>

            <section className="card">
              <div className="section-heading">
                <div className="section-icon">🔍</div>

                <div>
                  <h2>Search & Filter</h2>

                  <p>
                    Find specific grievances
                    quickly.
                  </p>
                </div>
              </div>

              <div className="filter-grid">
                <input
                  type="text"
                  placeholder="Search by name, location or issue..."
                  value={search}
                  onChange={(event) =>
                    setSearch(event.target.value)
                  }
                />

                <select
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(event.target.value)
                  }
                >
                  <option value="All">
                    All Statuses
                  </option>

                  <option value="Pending">
                    Pending
                  </option>

                  <option value="In Progress">
                    In Progress
                  </option>

                  <option value="Resolved">
                    Resolved
                  </option>
                </select>

                <select
                  value={priorityFilter}
                  onChange={(event) =>
                    setPriorityFilter(event.target.value)
                  }
                >
                  <option value="All">
                    All Priorities
                  </option>

                  <option value="High">High</option>

                  <option value="Medium">
                    Medium
                  </option>
                </select>

                <select
                  value={categoryFilter}
                  onChange={(event) =>
                    setCategoryFilter(event.target.value)
                  }
                >
                  <option value="All">
                    All Categories
                  </option>

                  <option value="Sanitation">
                    Sanitation
                  </option>

                  <option value="Electricity">
                    Electricity
                  </option>

                  <option value="Water Supply">
                    Water Supply
                  </option>

                  <option value="Roads & Transport">
                    Roads & Transport
                  </option>

                  <option value="Other">
                    Other
                  </option>
                </select>
              </div>
            </section>

            <section className="card">
              <div className="section-heading">
                <div className="section-icon">📋</div>

                <div>
                  <h2>Manage Grievances</h2>

                  <p>
                    {filteredGrievances.length} of{" "}
                    {total} grievances shown.
                  </p>
                </div>
              </div>

              {filteredGrievances.length === 0 ? (
                <div className="empty-state">
                  <span>🔎</span>

                  <p>
                    No grievances match your
                    filters.
                  </p>
                </div>
              ) : (
                <div className="grievance-list">
                  {filteredGrievances.map((item) => (
                    <div
                      className="grievance-card"
                      key={item.id}
                    >
                      <div className="grievance-top">
                        <div>
                          <span className="grievance-id">
                            GRIEVANCE #{item.id}
                          </span>

                          <h3>
                            {item.description}
                          </h3>
                        </div>

                        <span
                          className={getStatusClass(
                            item.status
                          )}
                        >
                          {item.status}
                        </span>
                      </div>

                      <div className="grievance-details">
                        <div>
                          <span>Citizen</span>

                          <strong>
                            {item.name}
                          </strong>
                        </div>

                        <div>
                          <span>Location</span>

                          <strong>
                            {item.location}
                          </strong>
                        </div>

                        <div>
                          <span>Category</span>

                          <strong>
                            {item.category}
                          </strong>
                        </div>

                        <div>
                          <span>Department</span>

                          <strong>
                            {item.department}
                          </strong>
                        </div>

                        <div>
                          <span>Priority</span>

                          <strong>
                            <span
                              className={getPriorityClass(
                                item.priority
                              )}
                            >
                              {item.priority}
                            </span>
                          </strong>
                        </div>

                        {item.status !== "Resolved" &&
                          item.deadline && (
                            <div>
                              <span>Deadline</span>

                              <strong>
                                {formatDeadline(
                                  item.deadline
                                )}
                              </strong>
                            </div>
                          )}
                      </div>

                      {item.status !== "Resolved" &&
                        requiresAction(item) && (
                          <div className="error-message">
                            ⚠️ Authority action required
                          </div>
                        )}

                      {item.status !== "Resolved" &&
                        isOverdue(item) && (
                          <div className="error-message">
                            🔴 This grievance is overdue.
                          </div>
                        )}

                      {item.media && item.media.length > 0 && (
                        <div className="attached-media-section">
                          <span className="media-title">
                            Attached Evidence ({item.media.length})
                          </span>
                          <div className="grievance-media-gallery">
                            {item.media.map((file) => (
                              <a
                                key={file.id}
                                href={`http://localhost:8080${file.filePath}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="grievance-media-item"
                                title={`Click to view ${file.fileName}`}
                              >
                                {file.fileType?.startsWith("video/") ? (
                                  <div className="video-thumb">🎥 {file.fileName}</div>
                                ) : (
                                  <img
                                    src={`http://localhost:8080${file.filePath}`}
                                    alt={file.fileName}
                                    className="grievance-media-thumb"
                                  />
                                )}
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="grievance-actions">
                        <select
                          value={item.status}
                          onChange={(event) =>
                            updateStatus(
                              item.id,
                              event.target.value
                            )
                          }
                        >
                          <option value="Pending">
                            Pending
                          </option>

                          <option value="In Progress">
                            In Progress
                          </option>

                          <option value="Resolved">
                            Resolved
                          </option>
                        </select>

                        <button
                          className="delete-button"
                          type="button"
                          onClick={() =>
                            deleteGrievance(item.id)
                          }
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <footer>
        <strong>CitySet</strong>

        <span>
          Building better cities, one grievance at a time.
        </span>
      </footer>
    </div>
  );
}

export default App;