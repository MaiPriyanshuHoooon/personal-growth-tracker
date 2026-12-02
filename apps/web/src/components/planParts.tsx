import type { Resource } from "@pgt/contracts";

export const ResourceName = ({ resource }: { resource: Resource }) =>
  resource.url ? (
    <a href={resource.url} target="_blank" rel="noreferrer" className="resource-link">
      {resource.name}
    </a>
  ) : (
    <span>{resource.name}</span>
  );

export const topicChips = (topics: string) => topics.split(/[;,·](?![^(]*\))/).map((topic) => topic.trim()).filter(Boolean);
