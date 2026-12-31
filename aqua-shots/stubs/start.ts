const b: any = () => new Promise(() => {});
b.middleware = () => b; b.inputValidator = () => b; b.validator = () => b; b.handler = () => b; b.server = () => b; b.client = () => b;
export const createServerFn = () => b;
export const createMiddleware = () => b;
export const useServerFn = (f: any) => f;
export const getRequest = () => null;
export const getRequestHeader = () => null;
export const getRequestIP = () => null; export const setResponseHeader = () => {}; export const getHeaders = () => ({}); export const getCookie = () => null; export const setCookie = () => {};
