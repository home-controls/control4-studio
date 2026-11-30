export interface Tag {
    name: string;
    commit: string;
}
export function candidateCheck(tag: string, commit: string, tags: Tag[]): {ok: boolean; message: string};
export function tagsIn(dir: string): {commit: string; tags: Tag[]};
