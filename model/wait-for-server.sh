#!/bin/sh
# wait-for-server.sh

# Wait for another container or service to be ready if needed
# Example: waiting for MongoDB (optional)
# echo "Waiting for MongoDB..."
# while ! nc -z db 27017; do
#   sleep 1
# done

# Run the command passed as arguments
exec "$@"