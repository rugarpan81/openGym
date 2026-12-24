// Where this version's code is (the AGPL asks that whoever has the app can get it). A released build
// names its repository (VITE_UPDATE_REPO, .github/workflows/wod-apk.yml) and is tagged with its
// version, so the link goes to exactly the code it was made from; any other build, to the branch.
export const UPSTREAM = 'https://github.com/DuarteSantos8/openGym'
export const sourceUrl = (version: string, repo: string | undefined = import.meta.env?.VITE_UPDATE_REPO): string =>
  (repo ? `https://github.com/${repo}/tree/v${version}` : 'https://github.com/rugarpan81/openGym/tree/wod')
