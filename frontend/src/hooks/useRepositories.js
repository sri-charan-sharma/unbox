import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchRepositories } from "../services/api";

export function useRepositories(authenticated) {
  const [repositories, setRepositories] = useState([]);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrev, setHasPrev] = useState(false);
  const [loading, setLoading] = useState(Boolean(authenticated));
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRepo, setSelectedRepo] = useState(null);

  const loadPage = useCallback(
    async (targetPage) => {
      if (!authenticated) {
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const data = await fetchRepositories({ page: targetPage, perPage: 20 });
        setRepositories(data.repositories || []);
        setPage(data.page || targetPage);
        setHasNext(Boolean(data.has_next));
        setHasPrev(Boolean(data.has_prev));
      } catch (err) {
        setError(err.message || "Failed to load repositories.");
      } finally {
        setLoading(false);
      }
    },
    [authenticated]
  );

  useEffect(() => {
    if (!authenticated) {
      return;
    }

    let cancelled = false;
    fetchRepositories({ page: 1, perPage: 20 })
      .then((data) => {
        if (!cancelled) {
          setRepositories(data.repositories || []);
          setPage(data.page || 1);
          setHasNext(Boolean(data.has_next));
          setHasPrev(Boolean(data.has_prev));
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "Failed to load repositories.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authenticated]);

  const filteredRepositories = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return repositories;
    }
    return repositories.filter((repo) => {
      const name = (repo.name || "").toLowerCase();
      const fullName = (repo.full_name || "").toLowerCase();
      const description = (repo.description || "").toLowerCase();
      const language = (repo.language || "").toLowerCase();
      return (
        name.includes(query) ||
        fullName.includes(query) ||
        description.includes(query) ||
        language.includes(query)
      );
    });
  }, [repositories, searchQuery]);

  return {
    repositories: filteredRepositories,
    totalLoaded: repositories.length,
    page,
    hasNext,
    hasPrev,
    loading,
    error,
    searchQuery,
    setSearchQuery,
    selectedRepo,
    setSelectedRepo,
    loadPage,
  };
}
