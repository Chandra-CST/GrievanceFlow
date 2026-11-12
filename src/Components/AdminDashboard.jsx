function AdminDashboard({
  total,
  pending,
  inProgress,
  resolved,
  highPriority,
  statusBreakdown,
  categoryCounts,
  locationInsights,
  search,
  setSearch,
  statusFilter,
  setStatusFilter,
  priorityFilter,
  setPriorityFilter,
  categoryFilter,
  setCategoryFilter,
  filteredGrievances,
  updateStatus,
  deleteGrievance,
  exportToCSV,
}) {
  function isOverdue(item) {
    if (item.status === "Resolved") {
      return false;
    }

    if (item.overdue === true) {
      return true;
    }

    if (!item.deadline) {
      return false;
    }

    return new Date(item.deadline).getTime() < new Date().getTime();
  }

  const actionRequiredCount = filteredGrievances.filter(
    (item) =>
      item.actionRequired &&
      item.status !== "Resolved"
  ).length;

  const overdueCount = filteredGrievances.filter(
    (item) => isOverdue(item)
  ).length;

  function formatDeadline(deadline) {
    if (!deadline) {
      return "No deadline";
    }

    return new Date(deadline).toLocaleString();
  }

  function getTimeRemaining(deadline) {
    if (!deadline) {
      return "";
    }

    const difference =
      new Date(deadline).getTime() -
      new Date().getTime();

    if (difference <= 0) {
      return "Overdue";
    }

    const totalMinutes = Math.floor(
      difference / (1000 * 60)
    );

    const days = Math.floor(
      totalMinutes / (60 * 24)
    );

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

  function getPriorityClass(priority) {
    if (priority === "Critical") {
      return "badge critical";
    }

    if (priority === "High") {
      return "badge high";
    }

    if (priority === "Medium") {
      return "badge medium";
    }

    return "badge low";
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

  return (
    <>
      <section>
        <h2>Admin Dashboard</h2>

        <div>
          <h3>Total</h3>
          <p>{total}</p>
        </div>

        <div>
          <h3>Pending</h3>
          <p>{pending}</p>
        </div>

        <div>
          <h3>In Progress</h3>
          <p>{inProgress}</p>
        </div>

        <div>
          <h3>Resolved</h3>
          <p>{resolved}</p>
        </div>

        <div>
          <h3>High Priority</h3>
          <p>{highPriority}</p>
        </div>

        <div>
          <h3>Action Required</h3>
          <p>{actionRequiredCount}</p>
        </div>

        <div>
          <h3>Overdue</h3>
          <p>{overdueCount}</p>
        </div>

        <button
          type="button"
          onClick={exportToCSV}
          disabled={total === 0}
        >
          Export CSV
        </button>
      </section>

      <section>
        <h2>Authority Action Queue</h2>

        {overdueCount > 0 && (
          <div className="authority-alert overdue-alert">
            <strong>
              🚨 {overdueCount} overdue grievance
              {overdueCount !== 1 ? "s" : ""}
            </strong>

            <p>
              Immediate authority action is required.
            </p>
          </div>
        )}

        {actionRequiredCount > 0 && (
          <div className="authority-alert action-alert">
            <strong>
              ⚠️ {actionRequiredCount} grievance
              {actionRequiredCount !== 1 ? "s" : ""} require action
            </strong>

            <p>
              These grievances are waiting for authority attention.
            </p>
          </div>
        )}

        {actionRequiredCount === 0 &&
          overdueCount === 0 && (
            <div className="authority-alert clear-alert">
              <strong>
                ✓ No pending authority actions
              </strong>

              <p>
                All current grievances are being handled within their workflow.
              </p>
            </div>
          )}
      </section>

      <section>
        <h2>Status Overview</h2>

        {total === 0 ? (
          <p>No grievances submitted yet.</p>
        ) : (
          statusBreakdown.map((item) => (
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
                    width: `${(item.count / total) * 100}%`,
                  }}
                />
              </span>

              <span className="stat-count">
                {item.count}
              </span>
            </div>
          ))
        )}
      </section>

      <section>
        <h2>Category Analytics</h2>

        {Object.keys(categoryCounts).length === 0 ? (
          <p>No category data available.</p>
        ) : (
          Object.entries(categoryCounts).map(
            ([category, count]) => (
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
                      width: `${(count / total) * 100}%`,
                    }}
                  />
                </span>

                <span className="stat-count">
                  {count}
                </span>
              </div>
            )
          )
        )}
      </section>

      <section>
        <h2>Location Insights</h2>

        {locationInsights.length === 0 ? (
          <p>No location data available.</p>
        ) : (
          locationInsights.map(
            ([location, count], index) => (
              <div key={location}>
                <h3>
                  #{index + 1} {location}
                </h3>

                <p>
                  {count} grievance
                  {count !== 1 ? "s" : ""}
                </p>
              </div>
            )
          )
        )}
      </section>

      <section>
        <h2>Search & Filter</h2>

        <input
          type="text"
          placeholder="Search grievances..."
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
          <option value="All">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="In Progress">
            In Progress
          </option>
          <option value="Resolved">Resolved</option>
        </select>

        <select
          value={priorityFilter}
          onChange={(event) =>
            setPriorityFilter(event.target.value)
          }
        >
          <option value="All">All Priorities</option>
          <option value="Critical">Critical</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>

        <select
          value={categoryFilter}
          onChange={(event) =>
            setCategoryFilter(event.target.value)
          }
        >
          <option value="All">All Categories</option>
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
          <option value="Other">Other</option>
        </select>
      </section>

      <section>
        <h2>Manage Grievances</h2>

        {filteredGrievances.length === 0 ? (
          <p>No grievances match your filters.</p>
        ) : (
          filteredGrievances.map((item) => (
            <div key={item.id}>
              <p>
                <strong>ID:</strong> {item.id}
              </p>

              <h3>{item.description}</h3>

              <p>Name: {item.name}</p>
              <p>Location: {item.location}</p>
              <p>Category: {item.category}</p>
              <p>Department: {item.department}</p>

              <p>
                Priority:{" "}
                <span
                  className={getPriorityClass(
                    item.priority
                  )}
                >
                  {item.priority}
                </span>
              </p>

              <p>
                Status:{" "}
                <span
                  className={getStatusClass(
                    item.status
                  )}
                >
                  {item.status}
                </span>
              </p>

              {item.deadline && (
                <div className="accountability-info">
                  <p>
                    <strong>SLA Deadline:</strong>{" "}
                    {formatDeadline(item.deadline)}
                  </p>

                  <p>
                    <strong>Time:</strong>{" "}
                    {getTimeRemaining(item.deadline)}
                  </p>
                </div>
              )}

              {item.actionRequired &&
                item.status !== "Resolved" && (
                  <div className="action-required">
                    🚨 <strong>ACTION REQUIRED</strong>
                  </div>
                )}

              {isOverdue(item) && (
                <div className="overdue-flag">
                  🔴 <strong>OVERDUE</strong>
                  <p>
                    Deadline has been crossed. Immediate authority action is required.
                  </p>
                </div>
              )}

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
                type="button"
                onClick={() =>
                  deleteGrievance(item.id)
                }
              >
                Delete
              </button>
            </div>
          ))
        )}
      </section>
    </>
  );
}

export default AdminDashboard;