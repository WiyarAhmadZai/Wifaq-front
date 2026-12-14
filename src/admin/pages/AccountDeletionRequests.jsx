import { useCallback, useEffect, useState } from "react";
import Swal from "sweetalert2";
import { get, post } from "../../api/axios";
import Can from "../guards/Can";

const STATUS = {
  pending: "Pending",
  completed: "Completed",
  rejected: "Rejected",
};

export default function AccountDeletionRequests() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await get("/access/account-deletion-requests");
      setRows(res.data?.data || []);
    } catch (e) {
      setError(e.response?.data?.message || "Could not load requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (row, action) => {
    if (action === "complete") {
      const result = await Swal.fire({
        title: "Delete account",
        text: "Close this school account? The person will no longer be able to sign in. Chat history and school records stay.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Delete account",
        cancelButtonText: "Cancel",
        confirmButtonColor: "#b91c1c",
      });
      if (!result.isConfirmed) return;
    }
    setBusyId(row.id);
    setError("");
    try {
      await post(`/access/account-deletion-requests/${row.id}/${action}`);
      await load();
    } catch (e) {
      setError(e.response?.data?.message || "Could not update this request.");
    } finally {
      setBusyId(null);
    }
  };

  const pending = rows.filter((row) => row.status === "pending");
  const earlier = rows.filter((row) => row.status !== "pending");

  return (
    <div className="p-4 sm:p-6 max-w-5xl">
      <h1 className="text-lg font-bold text-gray-800">Account deletion requests</h1>
      <p className="mt-1 text-sm text-gray-500">
        Someone asked to close a Wifaq Chat account. Reject leaves the account as it is. Delete account closes it. Neither happens by itself.
      </p>
      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
      {loading ? (
        <p className="mt-6 text-sm text-gray-400">Loading...</p>
      ) : (
        <>
          <RequestList title="Pending" rows={pending} empty="No pending requests." busyId={busyId} onDecide={decide} showActions />
          <RequestList title="Earlier requests" rows={earlier} empty="None yet." busyId={busyId} onDecide={decide} />
        </>
      )}
    </div>
  );
}

function RequestList({ title, rows, empty, busyId, onDecide, showActions = false }) {
  return (
    <section className="mt-6">
      <h2 className="text-sm font-semibold text-gray-700">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-gray-400">{empty}</p>
      ) : (
        <ul className="mt-2 divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
          {rows.map((row) => (
            <li key={row.id} className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900">{row.full_name}</p>
                  <p className="text-sm text-gray-600 break-all">{row.email}</p>
                  <p className="mt-1 text-sm text-gray-700">{row.reason || "No reason given."}</p>
                  <p className="mt-2 text-xs text-gray-500">
                    <span>{STATUS[row.status] || row.status}</span>
                    <span>{" · "}</span>
                    {row.account ? <span>{row.account.name}</span> : <span>No matching account</span>}
                    {row.processed_by ? <span>{" · "}{row.processed_by}</span> : null}
                  </p>
                </div>
                {showActions && (
                  <Can permission="users.delete">
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        disabled={busyId === row.id}
                        onClick={() => onDecide(row, "reject")}
                        className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        disabled={busyId === row.id || !row.account}
                        onClick={() => onDecide(row, "complete")}
                        className="rounded-lg bg-red-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                      >
                        Delete account
                      </button>
                    </div>
                  </Can>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
