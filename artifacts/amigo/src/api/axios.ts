import { customFetch } from "@workspace/api-client-react";

type RequestConfig = Parameters<typeof customFetch>[1];

const api = {
  get: async <T>(
    url: string,
    config: RequestConfig = {},
  ): Promise<T> => {
    return customFetch<T>(
      url,
      {
        ...config,
        method: "GET",
      },
    );
  },

  post: async <T>(
    url: string,
    data?: unknown,
    config: RequestConfig = {},
  ): Promise<T> => {
    const body =
      data !== undefined
        ? JSON.stringify(data)
        : undefined;

    return customFetch<T>(
      url,
      {
        ...config,
        method: "POST",
        body,
      },
    );
  },

  put: async <T>(
    url: string,
    data?: unknown,
    config: RequestConfig = {},
  ): Promise<T> => {
    const body =
      data !== undefined
        ? JSON.stringify(data)
        : undefined;

    return customFetch<T>(
      url,
      {
        ...config,
        method: "PUT",
        body,
      },
    );
  },

  patch: async <T>(
    url: string,
    data?: unknown,
    config: RequestConfig = {},
  ): Promise<T> => {
    const body =
      data !== undefined
        ? JSON.stringify(data)
        : undefined;

    return customFetch<T>(
      url,
      {
        ...config,
        method: "PATCH",
        body,
      },
    );
  },

  delete: async <T>(
    url: string,
    config: RequestConfig = {},
  ): Promise<T> => {
    return customFetch<T>(
      url,
      {
        ...config,
        method: "DELETE",
      },
    );
  },
};

export default api;